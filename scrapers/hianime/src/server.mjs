import Fastify from 'fastify';
import { HiAnime } from 'aniwatch';

const app = Fastify({ logger: true });
const scraper = new HiAnime.Scraper();

const PORT = Number(process.env.PORT ?? 3001);
const HOST = process.env.HOST ?? '0.0.0.0';

app.get('/health', async () => ({
  status: 'ok',
  service: 'hianime-api',
  timestamp: new Date().toISOString(),
}));

app.get('/api/home', async (_req, reply) => {
  try {
    const data = await scraper.getHomePage();
    return data;
  } catch (err) {
    app.log.error(err);
    return reply.code(502).send({ error: 'Failed to fetch HiAnime home page' });
  }
});

app.get('/api/search', async (req, reply) => {
  const { q = '', page = '1' } = req.query;
  if (!q || typeof q !== 'string') {
    return reply.code(400).send({ error: 'Query parameter "q" is required' });
  }
  try {
    const data = await scraper.search(q, Number(page) || 1);
    return data;
  } catch (err) {
    app.log.error(err);
    return reply.code(502).send({ error: 'Failed to search HiAnime' });
  }
});

app.get('/api/anime/:id', async (req, reply) => {
  const { id } = req.params;
  try {
    const data = await scraper.getInfo(id);
    return data;
  } catch (err) {
    app.log.error(err);
    return reply.code(502).send({ error: 'Failed to fetch anime info' });
  }
});

app.get('/api/episodes/:id', async (req, reply) => {
  const { id } = req.params;
  try {
    const data = await scraper.getEpisodes(id);
    return data;
  } catch (err) {
    app.log.error(err);
    return reply.code(502).send({ error: 'Failed to fetch episodes' });
  }
});

app.get('/api/sources', async (req, reply) => {
  const { episodeId, server = 'hd-1', category = 'sub' } = req.query;
  if (!episodeId || typeof episodeId !== 'string') {
    return reply.code(400).send({ error: 'Query parameter "episodeId" is required' });
  }
  try {
    const data = await scraper.getEpisodeSources(episodeId, server, category);
    return data;
  } catch (err) {
    app.log.error(err);
    return reply.code(502).send({ error: 'Failed to fetch episode sources' });
  }
});

app.listen({ port: PORT, host: HOST }).catch((err) => {
  app.log.error(err);
  process.exit(1);
});
