import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import { spawn } from 'node:child_process';
import type { FastifyInstance } from 'fastify';
import { peliApiProvider } from '../providers/peliapi.ts';
import { tmdbProvider } from '../providers/tmdb.ts';
import { anime1vProvider } from '../providers/anime1v.ts';
import { localMoviesProvider } from '../providers/localMovies.ts';
import { extractHlsFromEmbeds } from '../services/hlsExtractor.ts';

export async function registerMovieRoutes(app: FastifyInstance): Promise<void> {
  app.get<{ Querystring: { page?: string; type?: string; genre?: string } }>(
    '/api/v1/movies/catalog',
    async (req, reply) => {
      try {
        const page = Math.max(1, Number(req.query.page ?? 1) || 1);
        const remote = await peliApiProvider.getCatalog(page, req.query.type, req.query.genre);
        if (page === 1 && !req.query.genre) {
          const localItems = await localMoviesProvider.listMovies();
          if (localItems.length > 0 && Array.isArray(remote.items)) {
            return { ...remote, items: [...localItems, ...remote.items] };
          }
        }
        return remote;
      } catch (err) {
        app.log.error(err);
        return reply.code(502).send({ error: 'Failed to load movies catalog' });
      }
    }
  );

  app.get<{ Querystring: { q?: string } }>('/api/v1/movies/search', async (req, reply) => {
    const q = req.query.q?.trim();
    if (!q) return reply.code(400).send({ error: 'Query parameter "q" is required' });
    try {
      return await peliApiProvider.search(q);
    } catch (err) {
      app.log.error(err);
      return reply.code(502).send({ error: 'Failed to search movies' });
    }
  });

  app.get<{ Querystring: { url?: string } }>('/api/v1/movies/info', async (req, reply) => {
    const url = req.query.url?.trim();
    if (!url) return reply.code(400).send({ error: 'Query parameter "url" is required' });
    try {
      return await peliApiProvider.getInfo(url);
    } catch (err) {
      app.log.error(err);
      return reply.code(502).send({ error: 'Failed to load movie info' });
    }
  });

  app.get<{ Querystring: { url?: string; season?: string; episode?: string } }>(
    '/api/v1/movies/servers',
    async (req, reply) => {
      const url = req.query.url?.trim();
      if (!url) return reply.code(400).send({ error: 'Query parameter "url" is required' });
      try {
        const season = req.query.season ? Number(req.query.season) : 1;
        const episode = req.query.episode ? Number(req.query.episode) : 1;
        return await peliApiProvider.getServers(url, season, episode);
      } catch (err) {
        app.log.error(err);
        return reply.code(502).send({ error: 'Failed to load movie servers' });
      }
    }
  );

  app.get<{ Querystring: { name?: string } }>('/api/v1/movies/person', async (req, reply) => {
    const name = req.query.name?.trim();
    if (!name) return reply.code(400).send({ error: 'Query parameter "name" is required' });
    try {
      return await tmdbProvider.getPersonCredits(name);
    } catch (err) {
      app.log.error(err);
      return reply.code(502).send({ error: 'Failed to load person filmography' });
    }
  });

  app.get('/api/v1/movies/local', async () => {
    const items = await localMoviesProvider.listMovies();
    return { items, count: items.length };
  });

  app.get<{ Params: { file: string } }>('/api/v1/movies/local/stream/:file', async (req, reply) => {
    const filePath = localMoviesProvider.resolveSafeFilePath(req.params.file);
    if (!filePath) {
      return reply.code(400).send({ error: 'Invalid movie filename' });
    }

    let stat: fs.Stats;
    try {
      stat = await fsp.stat(filePath);
    } catch {
      return reply.code(404).send({ error: 'Local movie file not found' });
    }

    const ext = path.extname(filePath).toLowerCase();
    reply.header('Access-Control-Allow-Origin', '*');

    // MKV: remux on-the-fly to fragmented MP4 for native Roku playback
    if (ext === '.mkv') {
      reply.code(200).header('Content-Type', 'video/mp4');
      const ff = spawn('ffmpeg', [
        '-i',
        filePath,
        '-c:v',
        'copy',
        '-c:a',
        'aac',
        '-b:a',
        '192k',
        '-movflags',
        'frag_keyframe+empty_moov',
        '-f',
        'mp4',
        'pipe:1',
      ]);
      req.raw.on('close', () => ff.kill('SIGKILL'));
      return reply.send(ff.stdout);
    }

    // MP4/M4V/MOV: full HTTP Range (206 Partial Content) support for Roku seeking & buffering
    const fileSize = stat.size;
    const range = req.headers.range;
    reply.header('Accept-Ranges', 'bytes');
    reply.header('Content-Type', 'video/mp4');

    if (range) {
      const parts = range.replace(/bytes=/, '').split('-');
      const start = parseInt(parts[0], 10);
      const end = parts[1] ? parseInt(parts[1], 10) : Math.min(start + 2 * 1024 * 1024 - 1, fileSize - 1);
      if (Number.isNaN(start) || start >= fileSize || end >= fileSize || start > end) {
        return reply.code(416).header('Content-Range', `bytes */${fileSize}`).send();
      }
      const chunkSize = end - start + 1;
      reply
        .code(206)
        .header('Content-Range', `bytes ${start}-${end}/${fileSize}`)
        .header('Content-Length', String(chunkSize));
      return reply.send(fs.createReadStream(filePath, { start, end }));
    }

    reply.code(200).header('Content-Length', String(fileSize));
    return reply.send(fs.createReadStream(filePath));
  });

  app.get<{ Querystring: { url?: string } }>('/api/v1/movies/roku/stream', async (req, reply) => {
    const url = req.query.url?.trim();
    if (!url) return reply.code(400).send({ error: 'Query parameter "url" is required' });

    const forwardedProto = req.headers['x-forwarded-proto'];
    const proto =
      (Array.isArray(forwardedProto) ? forwardedProto[0] : forwardedProto)?.split(',')[0]?.trim() ||
      req.protocol ||
      'http';
    const host = req.headers.host || 'localhost:4000';
    const publicBase = `${proto}://${host}`;

    // Local movie direct stream (100% native Roku MP4/MKV)
    if (url.startsWith('local://')) {
      const encodedName = url.slice('local://'.length);
      const filePath = localMoviesProvider.resolveSafeFilePath(encodedName);
      if (!filePath) {
        return reply.code(404).send({ error: 'Película local no encontrada' });
      }
      return {
        url: `${publicBase}/api/v1/movies/local/stream/${encodedName}`,
        streamFormat: 'mp4',
      };
    }

    const rewriteOrigin = (rawUrl: string): string => {
      try {
        const parsed = new URL(rawUrl);
        if (parsed.pathname.startsWith('/api/v1/proxy/hls')) {
          return `${publicBase}${parsed.pathname}${parsed.search}`;
        }
      } catch {
        // keep rawUrl
      }
      return rawUrl;
    };

    try {
      const { sources } = await peliApiProvider.getServers(url);
      const direct = sources.find((s) => s.isM3U8 || s.url.includes('.mp4'));
      if (direct) {
        const proxied = direct.url.includes('/api/v1/proxy/hls')
          ? rewriteOrigin(direct.url)
          : `${publicBase}/api/v1/proxy/hls?url=${encodeURIComponent(direct.url)}`;
        return { url: proxied, streamFormat: direct.isM3U8 ? 'hls' : 'mp4' };
      }

      // Attempt to extract direct HLS/MP4 from embed mirrors via anime1v-api resolver
      const embedUrls = sources.map((s) => s.url).filter(Boolean);
      const resolved = await anime1vProvider.resolveEmbedUrlsToDirectStream(embedUrls);
      if (resolved) {
        return {
          url: rewriteOrigin(resolved.proxiedHlsUrl),
          streamFormat: resolved.mediaType === 'hls' ? 'hls' : 'mp4',
        };
      }

      // Headless Chromium fallback: intercept real .m3u8/.mp4 from JS embed players
      const extracted = await extractHlsFromEmbeds(embedUrls);
      if (extracted) {
        const refParam = extracted.referer ? `&ref=${encodeURIComponent(extracted.referer)}` : '';
        return {
          url: `${publicBase}/api/v1/proxy/hls?url=${encodeURIComponent(extracted.url)}${refParam}`,
          streamFormat: extracted.streamFormat,
        };
      }

      return reply.code(404).send({
        error: 'Esta película solo tiene servidores web embebidos (sin stream HLS/MP4 directo para Roku).',
      });
    } catch (err) {
      app.log.error(err);
      return reply.code(502).send({ error: 'Failed to resolve movie stream for Roku' });
    }
  });
}
