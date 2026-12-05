import Fastify from 'fastify';
import * as cheerio from 'cheerio';

const app = Fastify({ logger: true });
const BASE_URL = process.env.ANIMEFLV_BASE_URL ?? 'https://www3.animeflv.net';
const PORT = Number(process.env.PORT ?? 3002);
const HOST = process.env.HOST ?? '0.0.0.0';
const UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

async function fetchHtml(path) {
  const res = await fetch(`${BASE_URL}${path}`, {
    headers: { 'User-Agent': UA, Accept: 'text/html,application/xhtml+xml' },
  });
  if (!res.ok) throw new Error(`AnimeFLV upstream ${res.status} on ${path}`);
  return res.text();
}

app.get('/health', async () => ({
  status: 'ok',
  service: 'animeflv-api',
  timestamp: new Date().toISOString(),
}));

app.get('/api/latest', async (_req, reply) => {
  try {
    const html = await fetchHtml('/');
    const $ = cheerio.load(html);
    const items = [];
    $('ul.ListAnimes li article.Anime').each((_i, el) => {
      const href = $(el).find('a').attr('href') ?? '';
      const id = href.replace(/^\/anime\//, '');
      const title = $(el).find('h3.Title').text().trim();
      const poster = $(el).find('img').attr('src') ?? '';
      const type = $(el).find('span.Type').text().trim() || 'TV';
      if (id && title) {
        items.push({
          id,
          title,
          poster: poster.startsWith('http') ? poster : `${BASE_URL}${poster}`,
          type,
        });
      }
    });
    return { items };
  } catch (err) {
    app.log.error(err);
    return reply.code(502).send({ error: 'Failed to fetch AnimeFLV latest' });
  }
});

app.get('/api/search', async (req, reply) => {
  const { q = '', page = '1' } = req.query;
  if (!q || typeof q !== 'string') {
    return reply.code(400).send({ error: 'Query parameter "q" is required' });
  }
  try {
    const html = await fetchHtml(`/browse?q=${encodeURIComponent(q)}&page=${Number(page) || 1}`);
    const $ = cheerio.load(html);
    const results = [];
    $('ul.ListAnimes li article.Anime').each((_i, el) => {
      const href = $(el).find('a').attr('href') ?? '';
      const id = href.replace(/^\/anime\//, '');
      const title = $(el).find('h3.Title').text().trim();
      const poster = $(el).find('img').attr('src') ?? '';
      const type = $(el).find('span.Type').text().trim() || 'TV';
      if (id && title) {
        results.push({
          id,
          title,
          poster: poster.startsWith('http') ? poster : `${BASE_URL}${poster}`,
          type,
        });
      }
    });
    return { results, hasNextPage: $('ul.pagination li a[rel="next"]').length > 0 };
  } catch (err) {
    app.log.error(err);
    return reply.code(502).send({ error: 'Failed to search AnimeFLV' });
  }
});

app.get('/api/anime/:id', async (req, reply) => {
  const { id } = req.params;
  try {
    const html = await fetchHtml(`/anime/${encodeURIComponent(id)}`);
    const $ = cheerio.load(html);
    const title = $('h1.Title').text().trim();
    const posterRaw = $('div.AnimeCover img').attr('src') ?? '';
    const synopsis = $('div.Description p').text().trim();
    const status = $('p.AnmStts span').text().trim() || 'Unknown';
    const type = $('span.Type').first().text().trim() || 'TV';
    const genres = [];
    $('nav.Nvgnrs a').each((_i, el) => genres.push($(el).text().trim()));

    const episodesMatch = html.match(/var\s+episodes\s*=\s*(\[\[[\s\S]*?\]\]);/);
    const episodes = [];
    if (episodesMatch) {
      const parsed = JSON.parse(episodesMatch[1]);
      for (const [epNum] of parsed) {
        episodes.push({
          id: `${id}-${epNum}`,
          number: Number(epNum),
          title: `Episodio ${epNum}`,
        });
      }
      episodes.reverse();
    }

    return {
      id,
      title,
      poster: posterRaw.startsWith('http') ? posterRaw : `${BASE_URL}${posterRaw}`,
      synopsis,
      status,
      type,
      genres,
      episodes,
    };
  } catch (err) {
    app.log.error(err);
    return reply.code(502).send({ error: 'Failed to fetch AnimeFLV detail' });
  }
});

app.get('/api/episode/:episodeId', async (req, reply) => {
  const { episodeId } = req.params;
  try {
    const html = await fetchHtml(`/ver/${encodeURIComponent(episodeId)}`);
    const videosMatch = html.match(/var\s+videos\s*=\s*(\{[\s\S]*?\});/);
    const servers = videosMatch ? JSON.parse(videosMatch[1]) : { SUB: [] };
    return { episodeId, servers: servers.SUB ?? [] };
  } catch (err) {
    app.log.error(err);
    return reply.code(502).send({ error: 'Failed to fetch AnimeFLV episode servers' });
  }
});

app.listen({ port: PORT, host: HOST }).catch((err) => {
  app.log.error(err);
  process.exit(1);
});
