import type { FastifyInstance } from 'fastify';
import { peliApiProvider } from '../providers/peliapi.ts';
import { tmdbProvider } from '../providers/tmdb.ts';

export async function registerMovieRoutes(app: FastifyInstance): Promise<void> {
  app.get<{ Querystring: { page?: string; type?: string; genre?: string } }>(
    '/api/v1/movies/catalog',
    async (req, reply) => {
      try {
        const page = Math.max(1, Number(req.query.page ?? 1) || 1);
        return await peliApiProvider.getCatalog(page, req.query.type, req.query.genre);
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

  app.get<{ Querystring: { url?: string } }>('/api/v1/movies/roku/stream', async (req, reply) => {
    const url = req.query.url?.trim();
    if (!url) return reply.code(400).send({ error: 'Query parameter "url" is required' });
    try {
      const { sources } = await peliApiProvider.getServers(url);
      const direct = sources.find((s) => s.isM3U8 || s.url.endsWith('.mp4'));
      if (direct) {
        return { url: direct.url, streamFormat: direct.isM3U8 ? 'hls' : 'mp4' };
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
