import type {
  AnimeDetail,
  AnimeSummary,
  DownloadJob,
  Episode,
  EpisodeStreams,
  ProviderLang,
} from '../../../packages/shared/src/anime.ts';

const API_BASE = (import.meta.env.VITE_API_BASE_URL ?? 'http://localhost:4000/api/v1').replace(
  /\/+$/,
  ''
);

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    headers: { 'Content-Type': 'application/json', ...(init?.headers ?? {}) },
    ...init,
  });
  if (!res.ok) {
    throw new Error(`API ${res.status}: ${await res.text()}`);
  }
  if (res.status === 204) return undefined as T;
  return (await res.json()) as T;
}

export interface AnimeRelation {
  id: string;
  title: string;
  poster: string;
  format: string;
  relationType: string;
  year: number | null;
}

export interface EnrichedAnimeDetail extends AnimeDetail {
  nextAiringEpisode?: { episode: number; timeUntilAiring: number; airingAt: number } | null;
  relations?: AnimeRelation[];
}

export interface WeeklyScheduleDay {
  dayIndex: number;
  dayName: string;
  items: Array<AnimeSummary & { episode: number; airingAt: number }>;
}

export interface MovieItem {
  id: string;
  title: string;
  poster: string;
  url: string;
  type: string;
  year?: string | null;
  provider?: string;
}

export const api = {
  getTrending(lang: ProviderLang) {
    return request<{ spotlight: AnimeSummary[]; trending: AnimeSummary[] }>(
      `/catalog/trending?lang=${lang}`
    );
  },

  search(q: string, lang: ProviderLang, page = 1) {
    const params = new URLSearchParams({ q, lang, page: String(page) });
    return request<{ results: AnimeSummary[]; hasNextPage: boolean }>(
      `/catalog/search?${params.toString()}`
    );
  },

  getByGenre(genre: string, lang: ProviderLang, page = 1) {
    const params = new URLSearchParams({ lang, page: String(page) });
    return request<{ results: AnimeSummary[]; hasNextPage: boolean }>(
      `/catalog/genre/${encodeURIComponent(genre)}?${params.toString()}`
    );
  },

  getDetail(id: string, lang: ProviderLang) {
    return request<EnrichedAnimeDetail>(`/catalog/anime/${encodeURIComponent(id)}?lang=${lang}`);
  },

  getSchedule(lang: ProviderLang) {
    return request<{ days: WeeklyScheduleDay[] }>(`/catalog/schedule?lang=${lang}`);
  },

  getRandom(genres: string[], match: 'all' | 'any', lang: ProviderLang) {
    const params = new URLSearchParams({
      genres: genres.join(','),
      match,
      lang,
    });
    return request<{ anime: AnimeSummary | null }>(`/catalog/random?${params.toString()}`);
  },

  getEpisodes(id: string, lang: ProviderLang) {
    return request<{ animeId: string; total: number; episodes: Episode[] }>(
      `/catalog/anime/${encodeURIComponent(id)}/episodes?lang=${lang}`
    );
  },

  getStreams(episodeId: string, lang: ProviderLang, category = 'sub') {
    const params = new URLSearchParams({ episodeId, lang, category });
    return request<EpisodeStreams>(`/catalog/streams?${params.toString()}`);
  },

  saveProgress(payload: {
    animeId: string;
    episodeId: string;
    episodeNumber: number;
    positionSeconds: number;
    durationSeconds: number;
  }) {
    return request('/user/progress', {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
  },

  requestDownload(payload: {
    animeId: string;
    episodeId: string;
    episodeNumber: number;
    title: string;
    hlsUrl?: string;
    candidateUrls?: string[];
  }) {
    return request<DownloadJob>('/downloads', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  listDownloads() {
    return request<{ items: DownloadJob[] }>('/downloads');
  },

  getDownloadFileUrl(jobId: string) {
    return `${API_BASE}/downloads/${encodeURIComponent(jobId)}/file`;
  },

  getMoviesCatalog(page = 1) {
    return request<{ items: MovieItem[] }>(`/movies/catalog?page=${page}`);
  },

  searchMovies(q: string) {
    return request<{ results: MovieItem[] }>(`/movies/search?q=${encodeURIComponent(q)}`);
  },

  getMovieServers(url: string) {
    return request<{ sources: Array<{ url: string; quality: string; isM3U8: boolean }> }>(
      `/movies/servers?url=${encodeURIComponent(url)}`
    );
  },
};
