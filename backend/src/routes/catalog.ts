import type { FastifyInstance } from 'fastify';
import { hiAnimeProvider } from '../providers/hianime.ts';
import { animeFlvProvider } from '../providers/animeflv.ts';

function pickProvider(lang?: string) {
  return lang === 'es' ? animeFlvProvider : hiAnimeProvider;
}

export async function registerCatalogRoutes(app: FastifyInstance): Promise<void> {
  app.get<{ Querystring: { lang?: string } }>(
    '/api/v1/catalog/trending',
    async (req, reply) => {
      try {
        return await pickProvider(req.query.lang).getTrending();
      } catch (err) {
        app.log.error(err);
        return reply.code(502).send({ error: 'Failed to load trending catalog' });
      }
    }
  );

  app.get<{ Querystring: { q?: string; page?: string; lang?: string } }>(
    '/api/v1/catalog/search',
    async (req, reply) => {
      const q = req.query.q?.trim();
      if (!q) {
        return reply.code(400).send({ error: 'Query parameter "q" is required' });
      }
      try {
        const page = Math.max(1, Number(req.query.page ?? 1) || 1);
        return await pickProvider(req.query.lang).search(q, page);
      } catch (err) {
        app.log.error(err);
        return reply.code(502).send({ error: 'Failed to search catalog' });
      }
    }
  );

  app.get<{ Params: { id: string }; Querystring: { lang?: string } }>(
    '/api/v1/catalog/anime/:id',
    async (req, reply) => {
      try {
        return await pickProvider(req.query.lang).getDetail(req.params.id);
      } catch (err) {
        app.log.error(err);
        return reply.code(502).send({ error: 'Failed to load anime details' });
      }
    }
  );

  app.get<{ Params: { id: string }; Querystring: { lang?: string } }>(
    '/api/v1/catalog/anime/:id/episodes',
    async (req, reply) => {
      try {
        const episodes = await pickProvider(req.query.lang).getEpisodes(req.params.id);
        return { animeId: req.params.id, total: episodes.length, episodes };
      } catch (err) {
        app.log.error(err);
        return reply.code(502).send({ error: 'Failed to load episodes' });
      }
    }
  );

  app.get<{
    Querystring: { episodeId?: string; server?: string; category?: string; lang?: string };
  }>('/api/v1/catalog/streams', async (req, reply) => {
    const { episodeId, server = 'hd-1', category = 'sub', lang } = req.query;
    if (!episodeId) {
      return reply.code(400).send({ error: 'Query parameter "episodeId" is required' });
    }
    try {
      if (lang === 'es') {
        return await animeFlvProvider.getEpisodeStreams(episodeId);
      }
      return await hiAnimeProvider.getEpisodeStreams(episodeId, server, category);
    } catch (err) {
      app.log.error(err);
      return reply.code(502).send({ error: 'Failed to resolve episode streams' });
    }
  });
}
