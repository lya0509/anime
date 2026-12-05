import type { AnimeDetail, AnimeSummary, ProviderLang } from '../../../packages/shared/src/anime.ts';
import { config } from '../config.ts';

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
  try {
    const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=en&tl=es&dt=t&q=${encodeURIComponent(text.slice(0, 1500))}`;
    const res = await fetch(url, { signal: AbortSignal.timeout(4000) });
    if (!res.ok) return text;
    const data = (await res.json()) as [[string, string][]];
    const translated = data[0].map((seg) => seg[0]).join('');
    if (translated) {
      synopsisCache.set(text, translated);
      return translated;
    }
    return text;
  } catch {
    return text;
  }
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
  async getTrending(lang: ProviderLang): Promise<{ spotlight: AnimeSummary[]; trending: AnimeSummary[] }> {
    const query = `
      query ($page: Int, $perPage: Int) {
        Page(page: $page, perPage: $perPage) {
          media(type: ANIME, sort: TRENDING_DESC) {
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
    page = 1
  ): Promise<{ results: AnimeSummary[]; hasNextPage: boolean }> {
    const query = `
      query ($search: String, $page: Int, $perPage: Int) {
        Page(page: $page, perPage: $perPage) {
          pageInfo { hasNextPage }
          media(type: ANIME, search: $search, sort: POPULARITY_DESC) {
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
    page = 1
  ): Promise<{ results: AnimeSummary[]; hasNextPage: boolean }> {
    const query = `
      query ($genre: String, $page: Int, $perPage: Int) {
        Page(page: $page, perPage: $perPage) {
          pageInfo { hasNextPage }
          media(type: ANIME, genre: $genre, sort: POPULARITY_DESC) {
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
    }>(query, { genre, page, perPage: 24 });

    return {
      results: data.Page.media.map((m) => mapMedia(m, lang)),
      hasNextPage: data.Page.pageInfo.hasNextPage,
    };
  },

  async getDetail(anilistNumericId: number, lang: ProviderLang): Promise<AnimeDetail> {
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
        }
      }
    `;
    const data = await queryAniList<{ Media: AniListMedia }>(query, { id: anilistNumericId });
    const m = data.Media;
    const rawSynopsis = stripHtml(m.description);
    const synopsis = lang === 'es' ? await translateToSpanish(rawSynopsis) : rawSynopsis;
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
    } as AnimeDetail & { romajiTitle: string };
  },
};
