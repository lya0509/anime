import type { FastifyInstance } from 'fastify';
import { hiAnimeProvider } from '../providers/hianime.ts';
import { animeFlvProvider } from '../providers/animeflv.ts';
import { anilistProvider } from '../providers/anilist.ts';
import { anime1vProvider } from '../providers/anime1v.ts';

function pickProvider(lang?: string) {
  return lang === 'es' ? animeFlvProvider : hiAnimeProvider;
}

export async function registerCatalogRoutes(app: FastifyInstance): Promise<void> {
  app.get<{ Querystring: { lang?: string } }>(
    '/api/v1/catalog/trending',
    async (req, reply) => {
      const lang = req.query.lang === 'es' ? 'es' : 'en';
      try {
        // AniList GraphQL is instant (~200ms) and provides HD covers + ratings
        return await anilistProvider.getTrending(lang);
      } catch (err) {
        app.log.warn(err, 'AniList trending failed, falling back to scraper');
        try {
          return await pickProvider(lang).getTrending();
        } catch (fallbackErr) {
          app.log.error(fallbackErr);
          return reply.code(502).send({ error: 'Failed to load trending catalog' });
        }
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
      const lang = req.query.lang === 'es' ? 'es' : 'en';
      const page = Math.max(1, Number(req.query.page ?? 1) || 1);
      try {
        const [anilistRes, spanishItems] = await Promise.all([
          anilistProvider.search(q, lang, page),
          page === 1 ? anime1vProvider.searchSpanish(q) : Promise.resolve([]),
        ]);
        const seen = new Set(anilistRes.results.map((r) => r.title.toLowerCase()));
        const merged = [
          ...anilistRes.results,
          ...spanishItems.filter((item) => !seen.has(item.title.toLowerCase())),
        ];
        return { results: merged, hasNextPage: anilistRes.hasNextPage };
      } catch (err) {
        app.log.warn(err, 'AniList search failed, falling back to scraper');
        try {
          return await pickProvider(lang).search(q, page);
        } catch (fallbackErr) {
          app.log.error(fallbackErr);
          return reply.code(502).send({ error: 'Failed to search catalog' });
        }
      }
    }
  );

  app.get<{ Params: { genre: string }; Querystring: { page?: string; lang?: string } }>(
    '/api/v1/catalog/genre/:genre',
    async (req, reply) => {
      const lang = req.query.lang === 'es' ? 'es' : 'en';
      const page = Math.max(1, Number(req.query.page ?? 1) || 1);
      try {
        return await anilistProvider.getByGenre(req.params.genre, lang, page);
      } catch (err) {
        app.log.error(err);
        return reply.code(502).send({ error: 'Failed to load category' });
      }
    }
  );

  app.get<{ Querystring: { lang?: string } }>(
    '/api/v1/catalog/schedule',
    async (req, reply) => {
      const lang = req.query.lang === 'es' ? 'es' : 'en';
      try {
        return await anilistProvider.getWeeklySchedule(lang);
      } catch (err) {
        app.log.error(err);
        return reply.code(502).send({ error: 'Failed to load weekly schedule' });
      }
    }
  );

  app.get<{ Querystring: { genres?: string; match?: string; lang?: string } }>(
    '/api/v1/catalog/random',
    async (req, reply) => {
      const lang = req.query.lang === 'es' ? 'es' : 'en';
      const match = req.query.match === 'any' ? 'any' : 'all';
      const genres = (req.query.genres ?? '')
        .split(',')
        .map((g) => g.trim())
        .filter(Boolean);
      try {
        return await anilistProvider.getRandomByGenres(genres, match, lang);
      } catch (err) {
        app.log.error(err);
        return reply.code(502).send({ error: 'Failed to get random recommendation' });
      }
    }
  );

  app.get<{ Params: { id: string }; Querystring: { lang?: string } }>(
    '/api/v1/catalog/anime/:id',
    async (req, reply) => {
      const lang = req.query.lang === 'es' ? 'es' : 'en';
      if (req.params.id.startsWith('anilist-')) {
        const numericId = Number(req.params.id.replace('anilist-', ''));
        return await anilistProvider.getDetail(numericId, lang);
      }
      try {
        return await pickProvider(lang).getDetail(req.params.id);
      } catch (err) {
        app.log.error(err);
        return reply.code(502).send({ error: 'Failed to load anime details' });
      }
    }
  );

  app.get<{ Params: { id: string }; Querystring: { lang?: string } }>(
    '/api/v1/catalog/anime/:id/episodes',
    async (req, reply) => {
      const lang = req.query.lang === 'es' ? 'es' : 'en';
      if (req.params.id.startsWith('anilist-')) {
        const numericId = Number(req.params.id.replace('anilist-', ''));
        try {
          const detail = await anilistProvider.getDetail(numericId, lang);
          // For currently airing animes, only list episodes that have actually aired
          const airedCount = detail.nextAiringEpisode
            ? Math.max(1, detail.nextAiringEpisode.episode - 1)
            : detail.totalEpisodes || 12;
          const count = Math.min(airedCount, 100);
          const episodes = Array.from({ length: count }, (_, idx) => ({
            id: `${req.params.id}-ep-${idx + 1}`,
            number: idx + 1,
            title: `Episodio ${idx + 1}`,
            isFiller: false,
            thumbnail: detail.poster,
          }));
          return { animeId: req.params.id, total: episodes.length, episodes };
        } catch (err) {
          app.log.error(err);
          return reply.code(502).send({ error: 'Failed to load episodes' });
        }
      }
      try {
        const episodes = await pickProvider(lang).getEpisodes(req.params.id);
        return { animeId: req.params.id, total: episodes.length, episodes };
      } catch (err) {
        app.log.error(err);
        return reply.code(502).send({ error: 'Failed to load episodes' });
      }
    }
  );

  app.get<{ Querystring: { animeId?: string; ep?: string } }>(
    '/api/v1/catalog/roku/stream',
    async (req, reply) => {
      const { animeId, ep = '1' } = req.query;
      if (!animeId) {
        return reply.code(400).send({ error: 'animeId is required' });
      }
      const epNum = Math.max(1, Number(ep) || 1);
      let lookupTitle = animeId;
      if (animeId.startsWith('anilist-')) {
        try {
          const detail = (await anilistProvider.getDetail(
            Number(animeId.replace('anilist-', '')),
            'en'
          )) as { romajiTitle?: string; title?: string };
          lookupTitle = detail.romajiTitle || detail.title || lookupTitle;
        } catch {
          // keep animeId
        }
      }
      const resolved = await anime1vProvider.resolveDirectStreamForRokuAndMp4(lookupTitle, epNum);
      if (!resolved) {
        return reply.code(404).send({ error: 'No direct HLS/MP4 stream found for Roku' });
      }
      return {
        animeId,
        episode: epNum,
        title: lookupTitle,
        url: resolved.proxiedHlsUrl,
        streamFormat: resolved.mediaType === 'hls' ? 'hls' : 'mp4',
      };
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
      const anilistMatch = episodeId.match(/^anilist-(\d+)-ep-(\d+)$/);
      if (anilistMatch) {
        const anilistId = Number(anilistMatch[1]);
        const epNum = Number(anilistMatch[2]);
        const detail = (await anilistProvider.getDetail(
          anilistId,
          lang === 'es' ? 'es' : 'en'
        )) as Awaited<ReturnType<typeof anilistProvider.getDetail>> & { romajiTitle?: string };

        // AnimeAV1 indexes by Romaji (e.g. "Shingeki no Kyojin", "Boku no Hero Academia")
        const candidates = [detail.romajiTitle, detail.title].filter(
          (t): t is string => Boolean(t && t.trim())
        );
        for (const candidateTitle of candidates) {
          try {
            const res = await anime1vProvider.resolveEpisodeByTitle(
              candidateTitle,
              epNum,
              episodeId,
              detail.type
            );
            if (res.sources.length > 0) return res;
          } catch {
            // Try next title variant
          }
        }
        return reply.code(404).send({ error: 'No matching video found for this anime title' });
      }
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
