import type {
  AnimeDetail,
  AnimeSummary,
  Episode,
  EpisodeStreams,
  StreamSource,
} from '../../../packages/shared/src/anime.ts';
import { config } from '../config.ts';
import { buildProxyUrl } from '../services/hlsRewriter.ts';

async function fetchJson<T>(path: string): Promise<T> {
  const res = await fetch(`${config.animeflvScraperUrl}${path}`);
  if (!res.ok) {
    throw new Error(`AnimeFLV scraper error (${res.status}) on ${path}`);
  }
  return (await res.json()) as T;
}

interface RawFlvItem {
  id: string;
  title: string;
  poster: string;
  type?: string;
}

function mapSummary(item: RawFlvItem): AnimeSummary {
  return {
    id: item.id,
    title: item.title,
    poster: item.poster,
    type: item.type ?? 'TV',
    episodesSub: null,
    episodesDub: null,
    rating: null,
    provider: 'animeflv',
    lang: 'es',
  };
}

export const animeFlvProvider = {
  async getTrending(): Promise<{ spotlight: AnimeSummary[]; trending: AnimeSummary[] }> {
    const data = await fetchJson<{ items?: RawFlvItem[] }>('/api/latest');
    const mapped = (data.items ?? []).map(mapSummary);
    return {
      spotlight: mapped.slice(0, 5),
      trending: mapped,
    };
  },

  async search(query: string, page = 1): Promise<{ results: AnimeSummary[]; hasNextPage: boolean }> {
    const params = new URLSearchParams({ q: query, page: String(page) });
    const data = await fetchJson<{ results?: RawFlvItem[]; hasNextPage?: boolean }>(
      `/api/search?${params.toString()}`
    );
    return {
      results: (data.results ?? []).map(mapSummary),
      hasNextPage: Boolean(data.hasNextPage),
    };
  },

  async getDetail(id: string): Promise<AnimeDetail> {
    const data = await fetchJson<{
      id: string;
      title: string;
      poster: string;
      synopsis: string;
      status: string;
      type: string;
      genres: string[];
      episodes: Array<{ id: string; number: number; title: string }>;
    }>(`/api/anime/${encodeURIComponent(id)}`);

    return {
      id: data.id,
      title: data.title,
      poster: data.poster,
      type: data.type ?? 'TV',
      episodesSub: data.episodes?.length ?? null,
      episodesDub: null,
      rating: null,
      provider: 'animeflv',
      lang: 'es',
      synopsis: data.synopsis ?? '',
      genres: data.genres ?? [],
      status: data.status ?? 'Unknown',
      year: null,
      totalEpisodes: data.episodes?.length ?? null,
      anilistId: null,
      tmdbId: null,
    };
  },

  async getEpisodes(id: string): Promise<Episode[]> {
    const data = await fetchJson<{
      episodes?: Array<{ id: string; number: number; title: string }>;
    }>(`/api/anime/${encodeURIComponent(id)}`);

    return (data.episodes ?? []).map((ep) => ({
      id: ep.id,
      number: ep.number,
      title: ep.title,
      isFiller: false,
      thumbnail: null,
    }));
  },

  async getEpisodeStreams(episodeId: string): Promise<EpisodeStreams> {
    const data = await fetchJson<{
      servers?: Array<{ title?: string; server?: string; code?: string; url?: string }>;
    }>(`/api/episode/${encodeURIComponent(episodeId)}`);

    const baseProxyUrl = `${config.publicUrl}/api/v1/proxy/hls`;
    const sources: StreamSource[] = (data.servers ?? [])
      .filter((s) => Boolean(s.code || s.url))
      .map((s) => {
        const rawUrl = s.code ?? s.url ?? '';
        const isM3U8 = rawUrl.includes('.m3u8');
        return {
          url: isM3U8 ? buildProxyUrl(rawUrl, baseProxyUrl) : rawUrl,
          quality: s.title ?? s.server ?? 'embed',
          isM3U8,
        };
      });

    return {
      episodeId,
      sources,
      subtitles: [],
    };
  },
};
