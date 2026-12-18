import { chromium } from 'playwright-core';

export interface ExtractedStream {
  url: string;
  referer?: string;
  streamFormat: 'hls' | 'mp4';
}

const cache = new Map<string, { data: ExtractedStream; expiresAt: number }>();
const CACHE_TTL_MS = 15 * 60 * 1000;

function isDirectMediaUrl(url: string, contentType?: string): 'hls' | 'mp4' | null {
  const lower = url.toLowerCase();
  if (lower.includes('favicon') || lower.includes('.js') || lower.includes('.css')) return null;
  if (
    lower.includes('.m3u8') ||
    contentType?.toLowerCase().includes('mpegurl') ||
    contentType?.toLowerCase().includes('x-mpegurl')
  ) {
    return 'hls';
  }
  if (lower.includes('.mp4') || contentType?.toLowerCase().includes('video/mp4')) {
    return 'mp4';
  }
  return null;
}

async function extractFromSingleEmbed(
  embedUrl: string,
  timeoutMs = 14000
): Promise<ExtractedStream | null> {
  const cached = cache.get(embedUrl);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.data;
  }

  const executablePath = process.env.CHROMIUM_PATH || '/usr/bin/chromium-browser';
  let browser;
  try {
    browser = await chromium.launch({
      executablePath,
      headless: true,
      args: [
        '--no-sandbox',
        '--disable-setuid-sandbox',
        '--disable-dev-shm-usage',
        '--disable-gpu',
        '--autoplay-policy=no-user-gesture-required',
      ],
    });

    const context = await browser.newContext({
      userAgent:
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
      viewport: { width: 1280, height: 720 },
    });

    const page = await context.newPage();

    // Block heavy non-media assets to speed up extraction
    await page.route('**/*', (route) => {
      const rt = route.request().resourceType();
      if (rt === 'image' || rt === 'font' || rt === 'stylesheet') {
        return route.abort();
      }
      return route.continue();
    });

    let found: ExtractedStream | null = null;
    let resolveFound: ((val: ExtractedStream) => void) | null = null;
    const foundPromise = new Promise<ExtractedStream | null>((resolve) => {
      resolveFound = resolve;
      setTimeout(() => resolve(null), timeoutMs);
    });

    const recordMatch = (url: string, format: 'hls' | 'mp4', referer?: string) => {
      if (found) return;
      found = { url, referer: referer || embedUrl, streamFormat: format };
      cache.set(embedUrl, { data: found, expiresAt: Date.now() + CACHE_TTL_MS });
      if (resolveFound) resolveFound(found);
    };

    page.on('request', (req) => {
      const fmt = isDirectMediaUrl(req.url());
      if (fmt) {
        recordMatch(req.url(), fmt, req.headers()['referer']);
      }
    });

    page.on('response', (res) => {
      const fmt = isDirectMediaUrl(res.url(), res.headers()['content-type']);
      if (fmt) {
        recordMatch(res.url(), fmt, res.request().headers()['referer']);
      }
    });

    // Navigate without waiting for full load (embeds often keep ad trackers open)
    page.goto(embedUrl, { waitUntil: 'domcontentloaded', timeout: timeoutMs }).catch(() => {});

    // After 2.5s, click center of player to trigger play if needed
    setTimeout(() => {
      if (!found) {
        page.mouse.click(640, 360).catch(() => {});
      }
    }, 2500);

    return await foundPromise;
  } catch {
    return null;
  } finally {
    if (browser) {
      await browser.close().catch(() => {});
    }
  }
}

export async function extractHlsFromEmbeds(embedUrls: string[]): Promise<ExtractedStream | null> {
  // Prioritize hosts most likely to serve direct HLS quickly
  const priorityOrder = ['vidlink.pro', 'player.videasy.net', 'vidsrc', 'embed69.org'];
  const sorted = [...embedUrls].sort((a, b) => {
    const ia = priorityOrder.findIndex((p) => a.includes(p));
    const ib = priorityOrder.findIndex((p) => b.includes(p));
    return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib);
  });

  // Try top 3 mirrors sequentially (keeps RAM low)
  for (const url of sorted.slice(0, 3)) {
    const extracted = await extractFromSingleEmbed(url, 12000);
    if (extracted) return extracted;
  }
  return null;
}
