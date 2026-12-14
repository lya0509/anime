import { createConnection } from 'node:net';
import { config } from '../config.ts';

interface MemoryEntry {
  value: string;
  expiresAt: number;
}

const memoryCache = new Map<string, MemoryEntry>();
const MAX_MEMORY_ENTRIES = 500;

function parseRedisUrl(urlStr: string): { host: string; port: number } | null {
  try {
    const parsed = new URL(urlStr);
    return {
      host: parsed.hostname || '127.0.0.1',
      port: Number(parsed.port) || 6379,
    };
  } catch {
    return null;
  }
}

function encodeRespCommand(args: string[]): string {
  const parts = [`*${args.length}\r\n`];
  for (const arg of args) {
    const byteLen = Buffer.byteLength(arg, 'utf8');
    parts.push(`$${byteLen}\r\n${arg}\r\n`);
  }
  return parts.join('');
}

function sendRedisCommand(args: string[], timeoutMs = 800): Promise<string | null> {
  const target = parseRedisUrl(config.redisUrl);
  if (!target) return Promise.resolve(null);

  return new Promise((resolve) => {
    let settled = false;
    let buffer = Buffer.alloc(0);
    const socket = createConnection({ host: target.host, port: target.port });

    const done = (val: string | null) => {
      if (settled) return;
      settled = true;
      socket.destroy();
      resolve(val);
    };

    const timer = setTimeout(() => done(null), timeoutMs);

    socket.on('error', () => {
      clearTimeout(timer);
      done(null);
    });

    socket.on('connect', () => {
      socket.write(encodeRespCommand(args));
    });

    socket.on('data', (chunk) => {
      buffer = Buffer.concat([buffer, chunk]);
      const str = buffer.toString('utf8');

      // Simple string (+OK\r\n)
      if (str.startsWith('+') && str.includes('\r\n')) {
        clearTimeout(timer);
        done(str.slice(1, str.indexOf('\r\n')));
        return;
      }

      // Error (-ERR ...\r\n)
      if (str.startsWith('-') && str.includes('\r\n')) {
        clearTimeout(timer);
        done(null);
        return;
      }

      // Null bulk string ($-1\r\n)
      if (str.startsWith('$-1\r\n')) {
        clearTimeout(timer);
        done(null);
        return;
      }

      // Bulk string ($<len>\r\n<payload>\r\n)
      if (str.startsWith('$')) {
        const headerEnd = buffer.indexOf('\r\n');
        if (headerEnd === -1) return;
        const len = Number(buffer.subarray(1, headerEnd).toString('utf8'));
        if (Number.isNaN(len) || len < 0) {
          clearTimeout(timer);
          done(null);
          return;
        }
        const payloadStart = headerEnd + 2;
        if (buffer.length >= payloadStart + len + 2) {
          clearTimeout(timer);
          done(buffer.subarray(payloadStart, payloadStart + len).toString('utf8'));
        }
      }
    });
  });
}

function setMemory(key: string, value: string, ttlSeconds: number): void {
  if (memoryCache.size >= MAX_MEMORY_ENTRIES) {
    const oldestKey = memoryCache.keys().next().value;
    if (oldestKey) memoryCache.delete(oldestKey);
  }
  memoryCache.set(key, {
    value,
    expiresAt: Date.now() + ttlSeconds * 1000,
  });
}

function getMemory(key: string): string | null {
  const entry = memoryCache.get(key);
  if (!entry) return null;
  if (Date.now() > entry.expiresAt) {
    memoryCache.delete(key);
    return null;
  }
  return entry.value;
}

export const cacheService = {
  async getJson<T>(key: string): Promise<T | null> {
    const mem = getMemory(key);
    if (mem !== null) {
      try {
        return JSON.parse(mem) as T;
      } catch {
        memoryCache.delete(key);
      }
    }

    const raw = await sendRedisCommand(['GET', key]);
    if (raw === null) return null;

    setMemory(key, raw, 60);
    try {
      return JSON.parse(raw) as T;
    } catch {
      return null;
    }
  },

  async setJson<T>(key: string, value: T, ttlSeconds = 3600): Promise<void> {
    const serialized = JSON.stringify(value);
    setMemory(key, serialized, Math.min(ttlSeconds, 300));
    await sendRedisCommand(['SET', key, serialized, 'EX', String(Math.max(1, Math.floor(ttlSeconds)))]);
  },

  async getOrSet<T>(key: string, ttlSeconds: number, loader: () => Promise<T>): Promise<T> {
    const cached = await this.getJson<T>(key);
    if (cached !== null) return cached;
    const fresh = await loader();
    await this.setJson(key, fresh, ttlSeconds);
    return fresh;
  },

  clearMemory(): void {
    memoryCache.clear();
  },
};
