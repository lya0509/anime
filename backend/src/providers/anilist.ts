import type { AnimeDetail, AnimeSummary, ProviderLang } from '../../../packages/shared/src/anime.ts';
import { config } from '../config.ts';
import { cacheService } from '../services/cache.ts';

interface AniListMedia {
  id: number;
  title: { romaji?: string; english?: string };
  coverImage: { extraLarge?: string; large?: string };
  bannerImage?: string | null;
  format?: string | null;
  episodes?: number | null;
  averageScore?: number | null;
  description?: string | null;
  genres?: string[];
  status?: string | null;
  seasonYear?: number | null;
}

async function queryAniList<T>(query: string, variables: Record<string, unknown>): Promise<T> {
  const res = await fetch(config.anilistApiUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({ query, variables }),
  });
  if (!res.ok) {
    throw new Error(`AniList API error (${res.status})`);
  }
  const json = (await res.json()) as { data?: T; errors?: Array<{ message: string }> };
  if (json.errors?.length || !json.data) {
    throw new Error(json.errors?.[0]?.message ?? 'Empty AniList response');
  }
  return json.data;
}

function stripHtml(raw?: string | null): string {
  return (raw ?? '').replace(/<[^>]+>/g, '').trim();
}

const synopsisCache = new Map<string, string>();

async function translateToSpanish(text: string): Promise<string> {
  if (!text) return '';
  const cached = synopsisCache.get(text);
  if (cached) return cached;
  const snippet = text.slice(0, 1800);
  try {
    const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=en&tl=es&dt=t&q=${encodeURIComponent(snippet)}`;
    const res = await fetch(url, { signal: AbortSignal.timeout(8000) });
    if (res.ok) {
      const data = (await res.json()) as [[string, string][]];
      const translated = data[0].map((seg) => seg[0]).join('');
      if (translated) {
        synopsisCache.set(text, translated);
        return translated;
      }
    }
  } catch {
    // Fallback to MyMemory below
  }
  try {
    const mmUrl = `https://api.mymemory.translated.net/get?q=${encodeURIComponent(snippet.slice(0, 480))}&langpair=en|es`;
    const res = await fetch(mmUrl, { signal: AbortSignal.timeout(6000) });
    if (res.ok) {
      const data = (await res.json()) as { responseData?: { translatedText?: string } };
      if (data.responseData?.translatedText) {
        synopsisCache.set(text, data.responseData.translatedText);
        return data.responseData.translatedText;
      }
    }
  } catch {
    // Return original if both translators fail
  }
  return text;
}

function mapMedia(m: AniListMedia, lang: ProviderLang): AnimeSummary {
  return {
    id: `anilist-${m.id}`,
    title: m.title.english || m.title.romaji || `Anime #${m.id}`,
    poster: m.coverImage.extraLarge || m.coverImage.large || '',
    type: m.format ?? 'TV',
    episodesSub: m.episodes ?? null,
    episodesDub: null,
    rating: m.averageScore ? `${(m.averageScore / 10).toFixed(1)} ★` : null,
    provider: lang === 'es' ? 'animeflv' : 'hianime',
    lang,
  };
}

export const anilistProvider = {
  async getTrending(
    lang: ProviderLang,
    adultOnly = false
  ): Promise<{ spotlight: AnimeSummary[]; trending: AnimeSummary[] }> {
    const query = `
      query ($page: Int, $perPage: Int) {
        Page(page: $page, perPage: $perPage) {
          media(type: ANIME, isAdult: ${adultOnly ? 'true' : 'false'}, sort: ${adultOnly ? 'POPULARITY_DESC' : 'TRENDING_DESC'}) {
            id
            title { romaji english }
            coverImage { extraLarge large }
            bannerImage
            format
            episodes
            averageScore
          }
        }
      }
    `;
    const data = await queryAniList<{ Page: { media: AniListMedia[] } }>(query, {
      page: 1,
      perPage: 24,
    });
    const list = data.Page.media.map((m) => mapMedia(m, lang));
    return {
      spotlight: list.slice(0, 5),
      trending: list,
    };
  },

  async search(
    q: string,
    lang: ProviderLang,
    page = 1,
    adultOnly = false
  ): Promise<{ results: AnimeSummary[]; hasNextPage: boolean }> {
    const query = `
      query ($search: String, $page: Int, $perPage: Int) {
        Page(page: $page, perPage: $perPage) {
          pageInfo { hasNextPage }
          media(type: ANIME, isAdult: ${adultOnly ? 'true' : 'false'}, search: $search, sort: POPULARITY_DESC) {
            id
            title { romaji english }
            coverImage { extraLarge large }
            format
            episodes
            averageScore
          }
        }
      }
    `;
    const data = await queryAniList<{
      Page: { pageInfo: { hasNextPage: boolean }; media: AniListMedia[] };
    }>(query, { search: q, page, perPage: 24 });

    const mapped = data.Page.media.map((m) => mapMedia(m, lang));
    const qLower = q.toLowerCase();
    mapped.sort((a, b) => {
      const aStarts = a.title.toLowerCase().startsWith(qLower) ? 0 : 1;
      const bStarts = b.title.toLowerCase().startsWith(qLower) ? 0 : 1;
      return aStarts - bStarts;
    });

    return {
      results: mapped,
      hasNextPage: data.Page.pageInfo.hasNextPage,
    };
  },

  async getByGenre(
    genre: string,
    lang: ProviderLang,
    page = 1,
    allowAdult = false
  ): Promise<{ results: AnimeSummary[]; hasNextPage: boolean }> {
    if (genre === 'Hentai' && !allowAdult) {
      return { results: [], hasNextPage: false };
    }
    const TAG_ALIASES: Record<string, string> = {
      Harem: 'Male Harem',
    };
    const ANILIST_TAGS = new Set([
      'Isekai',
      'Shounen',
      'Seinen',
      'Shoujo',
      'Josei',
      'School',
      'Martial Arts',
      'Historical',
      'Harem',
      'Male Harem',
    ]);
    const effectiveValue = TAG_ALIASES[genre] ?? genre;
    const filterField = ANILIST_TAGS.has(genre) ? 'tag' : 'genre';
    const isAdultVal = allowAdult ? 'true' : 'false';
    const cacheKey = `anilist:genre:${effectiveValue.toLowerCase()}:${lang}:a${isAdultVal}:p${page}`;

    return cacheService.getOrSet(cacheKey, 3600, async () => {
      const query = `
        query ($genre: String, $page: Int, $perPage: Int) {
          Page(page: $page, perPage: $perPage) {
            pageInfo { hasNextPage }
            media(type: ANIME, ${filterField}: $genre, isAdult: ${isAdultVal}, sort: POPULARITY_DESC) {
              id
              title { romaji english }
              coverImage { extraLarge large }
              format
              episodes
              averageScore
            }
          }
        }
      `;
      const data = await queryAniList<{
        Page: { pageInfo: { hasNextPage: boolean }; media: AniListMedia[] };
      }>(query, { genre: effectiveValue, page, perPage: 24 });

      return {
        results: data.Page.media.map((m) => mapMedia(m, lang)),
        hasNextPage: data.Page.pageInfo.hasNextPage,
      };
    });
  },

  async getDetail(anilistNumericId: number, lang: ProviderLang) {
    const query = `
      query ($id: Int) {
        Media(id: $id, type: ANIME) {
          id
          title { romaji english }
          coverImage { extraLarge large }
          bannerImage
          format
          episodes
          averageScore
          description
          genres
          status
          seasonYear
          nextAiringEpisode {
            episode
            timeUntilAiring
            airingAt
          }
          relations {
            edges {
              relationType
              node {
                id
                type
                format
                seasonYear
                title { romaji english }
                coverImage { large }
              }
            }
          }
        }
      }
    `;
    const data = await queryAniList<{
      Media: AniListMedia & {
        nextAiringEpisode?: { episode: number; timeUntilAiring: number; airingAt: number } | null;
        relations?: {
          edges: Array<{
            relationType: string;
            node: {
              id: number;
              type: string;
              format?: string | null;
              seasonYear?: number | null;
              title: { romaji?: string; english?: string };
              coverImage?: { large?: string };
            };
          }>;
        };
      };
    }>(query, { id: anilistNumericId });
    const m = data.Media;
    const rawSynopsis = stripHtml(m.description);
    const synopsis = lang === 'es' ? await translateToSpanish(rawSynopsis) : rawSynopsis;

    const relations = (m.relations?.edges ?? [])
      .filter((e) => e.node?.type === 'ANIME')
      .map((e) => ({
        id: `anilist-${e.node.id}`,
        title: e.node.title.english || e.node.title.romaji || `Anime #${e.node.id}`,
        poster: e.node.coverImage?.large || '',
        format: e.node.format || 'TV',
        relationType: e.relationType,
        year: e.node.seasonYear ?? null,
      }))
      .sort((a, b) => (a.year ?? 9999) - (b.year ?? 9999));

    return {
      ...mapMedia(m, lang),
      synopsis,
      genres: m.genres ?? [],
      status: m.status ?? 'UNKNOWN',
      year: m.seasonYear ?? null,
      totalEpisodes: m.episodes ?? null,
      anilistId: m.id,
      tmdbId: null,
      romajiTitle: m.title.romaji || m.title.english || '',
      nextAiringEpisode: m.nextAiringEpisode ?? null,
      relations,
    };
  },

  async getWeeklySchedule(lang: ProviderLang) {
    const nowSec = Math.floor(Date.now() / 1000);
    const startOfWeek = nowSec - 86400;
    const endOfWeek = nowSec + 6 * 86400;
    const query = `
      query ($page: Int, $start: Int, $end: Int) {
        Page(page: $page, perPage: 50) {
          airingSchedules(airingAt_greater: $start, airingAt_lesser: $end, sort: TIME) {
            episode
            airingAt
            media {
              id
              isAdult
              title { romaji english }
              coverImage { large }
              format
              averageScore
            }
          }
        }
      }
    `;
    type SchedulePage = {
      Page: {
        airingSchedules: Array<{
          episode: number;
          airingAt: number;
          media: AniListMedia & { isAdult?: boolean };
        }>;
      };
    };

    // Fetch 4 pages (up to 200 episodes) so all 7 days (Mon-Sun) are covered
    const pages = await Promise.all([1, 2, 3, 4].map((page) =>
      queryAniList<SchedulePage>(query, { page, start: startOfWeek, end: endOfWeek }).catch(
        () => ({ Page: { airingSchedules: [] } })
      )
    ));
    const allSchedules = pages.flatMap((p) => p.Page.airingSchedules);

    const dayNames = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];
    const grouped: Record<
      number,
      Array<{
        id: string;
        title: string;
        poster: string;
        type: string;
        episode: number;
        airingAt: number;
        rating: string | null;
        provider: 'hianime' | 'animeflv';
        lang: ProviderLang;
      }>
    > = { 0: [], 1: [], 2: [], 3: [], 4: [], 5: [], 6: [] };

    for (const s of allSchedules) {
      if (!s.media || s.media.isAdult) continue;
      const dayIdx = new Date(s.airingAt * 1000).getDay();
      grouped[dayIdx].push({
        id: `anilist-${s.media.id}`,
        title: s.media.title.english || s.media.title.romaji || `Anime #${s.media.id}`,
        poster: s.media.coverImage?.large || '',
        type: s.media.format ?? 'TV',
        episode: s.episode,
        airingAt: s.airingAt,
        rating: s.media.averageScore ? `${(s.media.averageScore / 10).toFixed(1)} ★` : null,
        provider: lang === 'es' ? 'animeflv' : 'hianime',
        lang,
      });
    }

    // Order Monday (1) -> Sunday (0)
    const order = [1, 2, 3, 4, 5, 6, 0];
    return {
      days: order.map((dayIndex) => ({
        dayIndex,
        dayName: dayNames[dayIndex],
        items: grouped[dayIndex],
      })),
    };
  },

  async getRandomByGenres(
    genres: string[],
    match: 'all' | 'any',
    lang: ProviderLang
  ): Promise<{ anime: AnimeSummary | null }> {
    const TAG_ALIASES: Record<string, string> = {
      Harem: 'Male Harem',
    };
    const ANILIST_TAGS = new Set([
      'Isekai',
      'Shounen',
      'Seinen',
      'Shoujo',
      'Josei',
      'School',
      'Martial Arts',
      'Historical',
      'Harem',
      'Male Harem',
    ]);

    const mappedInput = genres.map((g) => TAG_ALIASES[g] ?? g);
    const effectiveList =
      mappedInput.length === 0
        ? []
        : match === 'any'
          ? [mappedInput[Math.floor(Math.random() * mappedInput.length)]]
          : mappedInput;

    const genreIn = effectiveList.filter((g) => !ANILIST_TAGS.has(g));
    const tagIn = effectiveList.filter((g) => ANILIST_TAGS.has(g));

    const randomPage = Math.floor(Math.random() * 3) + 1;
    const query = `
      query ($genreIn: [String], $tagIn: [String], $page: Int) {
        Page(page: $page, perPage: 30) {
          media(type: ANIME, isAdult: false, genre_in: $genreIn, tag_in: $tagIn, sort: POPULARITY_DESC) {
            id
            title { romaji english }
            coverImage { extraLarge large }
            format
            episodes
            averageScore
            genres
            tags { name }
          }
        }
      }
    `;

    const fetchPage = async (page: number) =>
      queryAniList<{
        Page: {
          media: Array<AniListMedia & { genres?: string[]; tags?: Array<{ name: string }> }>;
        };
      }>(query, {
        genreIn: genreIn.length > 0 ? genreIn : undefined,
        tagIn: tagIn.length > 0 ? tagIn : undefined,
        page,
      });

    let data = await fetchPage(randomPage);
    if (!data.Page.media.length && randomPage > 1) {
      data = await fetchPage(1);
    }

    let pool = data.Page.media;
    // Strict client-side verification when match === 'all' so every selected genre/tag is guaranteed
    if (match === 'all' && effectiveList.length > 0) {
      pool = pool.filter((m) => {
        const mGenres = new Set((m.genres ?? []).map((g) => g.toLowerCase()));
        const mTags = new Set((m.tags ?? []).map((t) => t.name.toLowerCase()));
        return effectiveList.every((req) => {
          const lower = req.toLowerCase();
          return mGenres.has(lower) || mTags.has(lower);
        });
      });
    }

    if (!pool.length) return { anime: null };
    const picked = pool[Math.floor(Math.random() * pool.length)];
    return { anime: mapMedia(picked, lang) };
  },
};
