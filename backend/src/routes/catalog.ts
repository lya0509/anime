import type { FastifyInstance } from 'fastify';
import { hiAnimeProvider } from '../providers/hianime.ts';
import { animeFlvProvider } from '../providers/animeflv.ts';
import { anilistProvider } from '../providers/anilist.ts';
import { anime1vProvider } from '../providers/anime1v.ts';
import { jikanProvider } from '../providers/jikan.ts';
import { jkanimeProvider } from '../providers/jkanime.ts';

function pickProvider(lang?: string) {
  return lang === 'es' ? animeFlvProvider : hiAnimeProvider;
}

export async function registerCatalogRoutes(app: FastifyInstance): Promise<void> {
  app.get<{ Querystring: { lang?: string; adult?: string } }>(
    '/api/v1/catalog/trending',
    async (req, reply) => {
      const lang = req.query.lang === 'es' ? 'es' : 'en';
      const adultOnly = req.query.adult === 'true';
      try {
        // AniList GraphQL is instant (~200ms) and provides HD covers + ratings
        return await anilistProvider.getTrending(lang, adultOnly);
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

  app.get<{ Querystring: { q?: string; page?: string; lang?: string; adult?: string } }>(
    '/api/v1/catalog/search',
    async (req, reply) => {
      const q = req.query.q?.trim();
      if (!q) {
        return reply.code(400).send({ error: 'Query parameter "q" is required' });
      }
      const lang = req.query.lang === 'es' ? 'es' : 'en';
      const page = Math.max(1, Number(req.query.page ?? 1) || 1);
      const allowAdult = req.query.adult === 'true';
      try {
        const [anilistRes, spanishItems] = await Promise.all([
          anilistProvider.search(q, lang, page, allowAdult),
          page === 1 && !allowAdult ? anime1vProvider.searchSpanish(q) : Promise.resolve([]),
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

  app.get<{ Params: { genre: string }; Querystring: { page?: string; lang?: string; adult?: string } }>(
    '/api/v1/catalog/genre/:genre',
    async (req, reply) => {
      const lang = req.query.lang === 'es' ? 'es' : 'en';
      const page = Math.max(1, Number(req.query.page ?? 1) || 1);
      const allowAdult = req.query.adult === 'true';
      try {
        return await anilistProvider.getByGenre(req.params.genre, lang, page, allowAdult);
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

  app.get<{ Params: { id: string }; Querystring: { title?: string } }>(
    '/api/v1/catalog/anime/:id/jikan',
    async (req, reply) => {
      let lookupTitle = req.query.title?.trim() ?? '';
      if (!lookupTitle && req.params.id.startsWith('anilist-')) {
        try {
          const detail = (await anilistProvider.getDetail(
            Number(req.params.id.replace('anilist-', '')),
            'en'
          )) as { romajiTitle?: string; title?: string };
          lookupTitle = detail.romajiTitle || detail.title || '';
        } catch {
          // ignore
        }
      }
      if (!lookupTitle) {
        return reply.code(400).send({ error: 'title or valid anilist id is required' });
      }
      const data = await jikanProvider.getEnrichedByTitle(lookupTitle);
      if (!data) {
        return reply.code(404).send({ error: 'Jikan metadata not found' });
      }
      return data;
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

      // Compute active public origin dynamically so Cloudflare/LAN URLs never go stale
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

      const candidateSet = new Set<string>();
      const addCandidate = (t?: string) => {
        if (!t) return;
        const clean = t.trim();
        if (!clean) return;
        candidateSet.add(clean);
        const stripped = clean
          .replace(/\b(\d+(?:st|nd|rd|th)\s+Season|Season\s+\d+|Part\s+\d+|Cour\s+\d+)\b/gi, '')
          .replace(/\s{2,}/g, ' ')
          .trim();
        if (stripped && stripped.length >= 3) {
          candidateSet.add(stripped);
        }
      };

      if (animeId.startsWith('anilist-')) {
        try {
          const detail = (await anilistProvider.getDetail(
            Number(animeId.replace('anilist-', '')),
            'en'
          )) as { romajiTitle?: string; title?: string };
          addCandidate(detail.romajiTitle);
          addCandidate(detail.title);
        } catch {
          // keep animeId
        }
      }
      if (candidateSet.size === 0) {
        addCandidate(animeId);
      }

      const candidates = Array.from(candidateSet);
      const primaryTitle = candidates[0] ?? animeId;

      // 1. Primary: AnimeAV1 direct HLS/MP4 across all title variants
      for (const candidateTitle of candidates) {
        try {
          const resolved = await anime1vProvider.resolveDirectStreamForRokuAndMp4(
            candidateTitle,
            epNum
          );
          if (resolved) {
            return {
              animeId,
              episode: epNum,
              title: primaryTitle,
              url: rewriteOrigin(resolved.proxiedHlsUrl),
              streamFormat: resolved.mediaType === 'hls' ? 'hls' : 'mp4',
            };
          }
        } catch {
          // Try next variant
        }
      }

      // 2. Fallback: HiAnime direct HLS (.m3u8) proxied through BFF with Referer
      for (const candidateTitle of candidates) {
        try {
          const searchRes = await hiAnimeProvider.search(candidateTitle, 1);
          const first = searchRes.results[0];
          if (!first?.id) continue;
          const eps = await hiAnimeProvider.getEpisodes(first.id);
          const targetEp = eps.find((e) => e.number === epNum) ?? eps[0];
          if (!targetEp?.id) continue;

          for (const server of ['hd-1', 'hd-2']) {
            try {
              const streams = await hiAnimeProvider.getEpisodeStreams(targetEp.id, server, 'sub');
              const hlsSource = streams.sources.find((s) => s.isM3U8 || s.url.includes('.m3u8'));
              if (hlsSource?.url) {
                const proxiedUrl = hlsSource.url.includes('/api/v1/proxy/hls')
                  ? rewriteOrigin(hlsSource.url)
                  : `${publicBase}/api/v1/proxy/hls?url=${encodeURIComponent(hlsSource.url)}`;
                return {
                  animeId,
                  episode: epNum,
                  title: primaryTitle,
                  url: proxiedUrl,
                  streamFormat: 'hls',
                };
              }
            } catch {
              // Try next server
            }
          }
        } catch {
          // ignore fallback error
        }
      }

      return reply.code(404).send({ error: 'No direct HLS/MP4 stream found for Roku' });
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

        // 1. Primary: AnimeAV1 (Romaji / display title)
        const candidates = [detail.romajiTitle, detail.title].filter(
          (t): t is string => Boolean(t && t.trim())
        );
        for (const candidateTitle of candidates) {
          try {
            const res = await anime1vProvider.resolveEpisodeByTitle(
              candidateTitle,
              epNum,
              episodeId,
              detail.type,
              'animeav1.com'
            );
            if (res.sources.length > 0) return res;
          } catch {
            // Try next title variant
          }
        }

        // 2. Fallback ES: JKAnime
        for (const candidateTitle of candidates) {
          try {
            const jkRes = await jkanimeProvider.resolveEpisodeByTitle(
              candidateTitle,
              epNum,
              episodeId
            );
            if (jkRes && jkRes.sources.length > 0) return jkRes;
          } catch {
            // Try next title variant
          }
        }

        // 3. Fallback Universal HLS: HiAnime (strict title match to never play wrong anime)
        for (const candidateTitle of candidates) {
          try {
            const searchRes = await hiAnimeProvider.search(candidateTitle, 1);
            const qTokens = candidateTitle
              .toLowerCase()
              .replace(/[^a-z0-9\s]/g, ' ')
              .split(/\s+/)
              .filter((w) => w.length > 2);
            const first = searchRes.results.find((item) => {
              const t = item.title.toLowerCase();
              if (qTokens.length === 0) return t.includes(candidateTitle.toLowerCase());
              const hits = qTokens.filter((w) => t.includes(w)).length;
              return hits / qTokens.length >= 0.6;
            });
            if (first?.id) {
              const eps = await hiAnimeProvider.getEpisodes(first.id);
              const targetEp = eps.find((e) => e.number === epNum) ?? eps[0];
              if (targetEp?.id) {
                const hiRes = await hiAnimeProvider.getEpisodeStreams(targetEp.id, server, category);
                if (hiRes.sources.length > 0) return hiRes;
              }
            }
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
