import Fastify from 'fastify';
import * as cheerio from 'cheerio';

const BASE_URL = 'https://jkanime.net';
const USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

const app = Fastify({ logger: true });

async function fetchHtml(url) {
  const res = await fetch(url, {
    headers: {
      'User-Agent': USER_AGENT,
      Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
      'Accept-Language': 'es-ES,es;q=0.9,en;q=0.8',
      Referer: BASE_URL,
    },
    signal: AbortSignal.timeout(10000),
  });
  if (!res.ok) {
    throw new Error(`JKAnime HTTP ${res.status} for ${url}`);
  }
  return res.text();
}

app.get('/health', async () => ({ status: 'ok', service: 'jkanime-api' }));

app.get('/api/v1/search', async (req, reply) => {
  const q = String(req.query?.q ?? '').trim();
  if (!q) return reply.code(400).send({ error: 'q is required' });

  try {
    const slugQuery = q.replace(/\s+/g, '_');
    const html = await fetchHtml(`${BASE_URL}/buscar/${encodeURIComponent(slugQuery)}/1/`);
    const $ = cheerio.load(html);
    const results = [];

    $('.anime__item').each((_, el) => {
      const link = $(el).find('a').first().attr('href') || '';
      const title = $(el).find('h5 a, .anime__item__text h5').first().text().trim();
      const poster = $(el).find('.anime__item__pic').attr('data-setbg') || '';
      const slug = link.replace(BASE_URL, '').replace(/^\/|\/$/g, '');
      if (slug && title) {
        results.push({ slug, title, poster });
      }
    });

    return { results };
  } catch (err) {
    app.log.warn(err, 'JKAnime search failed');
    return { results: [] };
  }
});

app.get('/api/v1/servers', async (req, reply) => {
  const slug = String(req.query?.slug ?? '').trim();
  const ep = Math.max(1, Number(req.query?.ep ?? 1) || 1);
  if (!slug) return reply.code(400).send({ error: 'slug is required' });

  try {
    const html = await fetchHtml(`${BASE_URL}/${encodeURIComponent(slug)}/${ep}/`);
    const servers = [];

    // Extract video[i] = '<iframe src="...">' patterns used by JKAnime
    const iframeRegex = /video\[\d+\]\s*=\s*['"]<iframe[^>]+src=["']([^"']+)["']/gi;
    let match;
    let idx = 1;
    while ((match = iframeRegex.exec(html)) !== null) {
      const rawUrl = match[1];
      if (rawUrl) {
        const fullUrl = rawUrl.startsWith('http') ? rawUrl : `${BASE_URL}${rawUrl.startsWith('/') ? '' : '/'}${rawUrl}`;
        servers.push({ name: `JKAnime #${idx}`, url: fullUrl });
        idx += 1;
      }
    }

    // Also inspect servers array JSON if present
    const serversJsonMatch = html.match(/var\s+servers\s*=\s*(\[[\s\S]*?\]);/);
    if (serversJsonMatch) {
      try {
        const parsed = JSON.parse(serversJsonMatch[1]);
        for (const item of parsed) {
          if (item?.remote) {
            const decoded = Buffer.from(String(item.remote), 'base64').toString('utf8');
            if (decoded.startsWith('http')) {
              servers.push({ name: item.server || 'JKAnime', url: decoded });
            }
          }
        }
      } catch {
        // ignore malformed JSON
      }
    }

    return { slug, ep, servers };
  } catch (err) {
    app.log.warn(err, 'JKAnime servers failed');
    return { slug, ep, servers: [] };
  }
});

const port = Number(process.env.PORT ?? 3005);
const host = process.env.HOST ?? '0.0.0.0';

app.listen({ port, host }).catch((err) => {
  app.log.error(err);
  process.exit(1);
});
