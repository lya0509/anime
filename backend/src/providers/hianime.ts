import type {
  AnimeDetail,
  AnimeSummary,
  Episode,
  EpisodeStreams,
  StreamSource,
  SubtitleTrack,
} from '../../../packages/shared/src/anime.ts';
import { config } from '../config.ts';
import { buildProxyUrl } from '../services/hlsRewriter.ts';

async function fetchJson<T>(path: string): Promise<T> {
  const res = await fetch(`${config.hianimeScraperUrl}${path}`);
  if (!res.ok) {
    throw new Error(`HiAnime scraper error (${res.status}) on ${path}`);
  }
  return (await res.json()) as T;
}

interface RawHiAnimeItem {
  id: string;
  name: string;
  poster: string;
  type?: string;
  rating?: string | null;
  episodes?: { sub?: number | null; dub?: number | null };
}

function mapSummary(item: RawHiAnimeItem): AnimeSummary {
  return {
    id: item.id,
    title: item.name,
    poster: item.poster,
    type: item.type ?? 'TV',
    episodesSub: item.episodes?.sub ?? null,
    episodesDub: item.episodes?.dub ?? null,
    rating: item.rating ?? null,
    provider: 'hianime',
    lang: 'en',
  };
}

export const hiAnimeProvider = {
  async getTrending(): Promise<{ spotlight: AnimeSummary[]; trending: AnimeSummary[] }> {
    const data = await fetchJson<{
      spotlightAnimes?: RawHiAnimeItem[];
      trendingAnimes?: RawHiAnimeItem[];
    }>('/api/home');

    return {
      spotlight: (data.spotlightAnimes ?? []).map(mapSummary),
      trending: (data.trendingAnimes ?? []).map(mapSummary),
    };
  },

  async search(query: string, page = 1): Promise<{ results: AnimeSummary[]; hasNextPage: boolean }> {
    const params = new URLSearchParams({ q: query, page: String(page) });
    const data = await fetchJson<{
      animes?: RawHiAnimeItem[];
      hasNextPage?: boolean;
    }>(`/api/search?${params.toString()}`);

    return {
      results: (data.animes ?? []).map(mapSummary),
      hasNextPage: Boolean(data.hasNextPage),
    };
  },

  async getDetail(id: string): Promise<AnimeDetail> {
    const data = await fetchJson<{
      anime?: {
        info?: {
          id: string;
          name: string;
          poster: string;
          description?: string;
          anilistId?: number | null;
          stats?: {
            type?: string;
            rating?: string | null;
            episodes?: { sub?: number | null; dub?: number | null };
          };
        };
        moreInfo?: {
          genres?: string[];
          status?: string;
          aired?: string;
        };
      };
    }>(`/api/anime/${encodeURIComponent(id)}`);

    const info = data.anime?.info;
    const more = data.anime?.moreInfo;
    if (!info) {
      throw new Error(`Anime not found: ${id}`);
    }

    const yearMatch = more?.aired?.match(/\b(19|20)\d{2}\b/);

    return {
      id: info.id,
      title: info.name,
      poster: info.poster,
      type: info.stats?.type ?? 'TV',
      episodesSub: info.stats?.episodes?.sub ?? null,
      episodesDub: info.stats?.episodes?.dub ?? null,
      rating: info.stats?.rating ?? null,
      provider: 'hianime',
      lang: 'en',
      synopsis: info.description ?? '',
      genres: more?.genres ?? [],
      status: more?.status ?? 'Unknown',
      year: yearMatch ? Number(yearMatch[0]) : null,
      totalEpisodes: info.stats?.episodes?.sub ?? null,
      anilistId: info.anilistId ?? null,
      tmdbId: null,
    };
  },

  async getEpisodes(id: string): Promise<Episode[]> {
    const data = await fetchJson<{
      episodes?: Array<{
        episodeId: string;
        number: number;
        title?: string;
        isFiller?: boolean;
      }>;
    }>(`/api/episodes/${encodeURIComponent(id)}`);

    return (data.episodes ?? []).map((ep) => ({
      id: ep.episodeId,
      number: ep.number,
      title: ep.title ?? `Episode ${ep.number}`,
      isFiller: Boolean(ep.isFiller),
      thumbnail: null,
    }));
  },

  async getEpisodeStreams(
    episodeId: string,
    server = 'hd-1',
    category = 'sub'
  ): Promise<EpisodeStreams> {
    const params = new URLSearchParams({ episodeId, server, category });
    const data = await fetchJson<{
      headers?: { Referer?: string };
      sources?: Array<{ url: string; quality?: string; isM3U8?: boolean }>;
      subtitles?: Array<{ url: string; lang?: string }>;
      intro?: { start: number; end: number };
      outro?: { start: number; end: number };
    }>(`/api/sources?${params.toString()}`);

    const referer = data.headers?.Referer;
    const baseProxyUrl = `${config.publicUrl}/api/v1/proxy/hls`;

    const sources: StreamSource[] = (data.sources ?? []).map((src) => ({
      url: buildProxyUrl(src.url, baseProxyUrl, referer),
      quality: src.quality ?? 'auto',
      isM3U8: src.isM3U8 ?? src.url.includes('.m3u8'),
    }));

    const subtitles: SubtitleTrack[] = (data.subtitles ?? [])
      .filter((sub) => sub.url && sub.lang && sub.lang.toLowerCase() !== 'thumbnails')
      .map((sub) => ({
        url: buildProxyUrl(sub.url, baseProxyUrl, referer),
        lang: sub.lang ?? 'unknown',
        label: sub.lang ?? 'Unknown',
      }));

    return {
      episodeId,
      sources,
      subtitles,
      intro: data.intro,
      outro: data.outro,
    };
  },
};
