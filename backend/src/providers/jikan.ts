import { config } from '../config.ts';
import { cacheService } from '../services/cache.ts';

export interface JikanRecommendation {
  malId: number;
  title: string;
  poster: string;
  url: string;
  votes: number;
}

export interface JikanEnrichedData {
  malId: number;
  title: string;
  score: number | null;
  scoredBy: number | null;
  rank: number | null;
  popularity: number | null;
  rating: string | null;
  trailerYoutubeId: string | null;
  trailerEmbedUrl: string | null;
  studios: string[];
  malUrl: string;
  recommendations: JikanRecommendation[];
}

let lastRequestAt = 0;

async function jikanFetch<T>(path: string): Promise<T | null> {
  // Respect Jikan v4 rate limit (max ~2 req/s to stay safely under 3 req/s)
  const now = Date.now();
  const waitMs = Math.max(0, 550 - (now - lastRequestAt));
  if (waitMs > 0) {
    await new Promise((r) => setTimeout(r, waitMs));
  }
  lastRequestAt = Date.now();

  try {
    const res = await fetch(`${config.jikanApiUrl}${path}`, {
      headers: {
        Accept: 'application/json',
        'User-Agent': 'EchadoAnimeBFF/1.0',
      },
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  }
}

export const jikanProvider = {
  async getEnrichedByTitle(title: string): Promise<JikanEnrichedData | null> {
    const normalized = title.trim().toLowerCase();
    if (!normalized) return null;

    const cacheKey = `jikan:title:${normalized}`;
    const cached = await cacheService.getJson<JikanEnrichedData>(cacheKey);
    if (cached) return cached;

    const searchData = await jikanFetch<{
      data?: Array<{
        mal_id: number;
        title: string;
        score?: number | null;
        scored_by?: number | null;
        rank?: number | null;
        popularity?: number | null;
        rating?: string | null;
        url?: string;
        trailer?: { youtube_id?: string | null; embed_url?: string | null };
        studios?: Array<{ name: string }>;
      }>;
    }>(`/anime?q=${encodeURIComponent(title.trim())}&limit=1&sfw=true`);

    const match = searchData?.data?.[0];
    if (!match) return null;

    const recData = await jikanFetch<{
      data?: Array<{
        entry: {
          mal_id: number;
          title: string;
          url: string;
          images?: { jpg?: { image_url?: string }; webp?: { image_url?: string } };
        };
        votes: number;
      }>;
    }>(`/anime/${match.mal_id}/recommendations`);

    const recommendations: JikanRecommendation[] = (recData?.data ?? []).slice(0, 8).map((item) => ({
      malId: item.entry.mal_id,
      title: item.entry.title,
      poster: item.entry.images?.webp?.image_url ?? item.entry.images?.jpg?.image_url ?? '',
      url: item.entry.url,
      votes: item.votes ?? 0,
    }));

    const enriched: JikanEnrichedData = {
      malId: match.mal_id,
      title: match.title,
      score: match.score ?? null,
      scoredBy: match.scored_by ?? null,
      rank: match.rank ?? null,
      popularity: match.popularity ?? null,
      rating: match.rating ?? null,
      trailerYoutubeId: match.trailer?.youtube_id ?? null,
      trailerEmbedUrl: match.trailer?.embed_url ?? null,
      studios: (match.studios ?? []).map((s) => s.name),
      malUrl: match.url ?? `https://myanimelist.net/anime/${match.mal_id}`,
      recommendations,
    };

    // Cache for 12 hours in Redis + memory
    await cacheService.setJson(cacheKey, enriched, 12 * 3600);
    return enriched;
  },
};
