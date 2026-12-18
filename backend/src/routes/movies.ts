import type { FastifyInstance } from 'fastify';
import { peliApiProvider } from '../providers/peliapi.ts';
import { tmdbProvider } from '../providers/tmdb.ts';
import { anime1vProvider } from '../providers/anime1v.ts';
import { extractHlsFromEmbeds } from '../services/hlsExtractor.ts';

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

    const forwardedProto = req.headers['x-forwarded-proto'];
    const proto =
      (Array.isArray(forwardedProto) ? forwardedProto[0] : forwardedProto)?.split(',')[0]?.trim() ||
      req.protocol ||
      'http';
    const host = req.headers.host || 'localhost:4000';
    const publicBase = `${proto}://${host}`;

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
