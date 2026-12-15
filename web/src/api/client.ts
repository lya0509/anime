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

export interface JikanMetadata {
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
  recommendations: Array<{
    malId: number;
    title: string;
    poster: string;
    url: string;
    votes: number;
  }>;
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

export interface MovieEpisode {
  number: number;
  title: string;
  season: number;
  url?: string;
}

export interface MovieSeason {
  number: number;
  name: string;
  episodes: MovieEpisode[];
}

export interface MovieServerSource {
  url: string;
  quality: string;
  isM3U8: boolean;
}

export interface MovieDetail extends MovieItem {
  synopsis: string;
  rating?: string | null;
  runtime?: string | null;
  genres: string[];
  cast: string[];
  directors: string[];
  isSeries: boolean;
  seasons: MovieSeason[];
  servers: MovieServerSource[];
  related?: MovieItem[];
}

export const api = {
  getTrending(lang: ProviderLang, adult = false) {
    const qs = adult ? `&adult=true` : '';
    return request<{ spotlight: AnimeSummary[]; trending: AnimeSummary[] }>(
      `/catalog/trending?lang=${lang}${qs}`
    );
  },

  search(q: string, lang: ProviderLang, page = 1, adult = false) {
    const params = new URLSearchParams({ q, lang, page: String(page) });
    if (adult) params.set('adult', 'true');
    return request<{ results: AnimeSummary[]; hasNextPage: boolean }>(
      `/catalog/search?${params.toString()}`
    );
  },

  getByGenre(genre: string, lang: ProviderLang, page = 1, adult = false) {
    const params = new URLSearchParams({ lang, page: String(page) });
    if (adult) params.set('adult', 'true');
    return request<{ results: AnimeSummary[]; hasNextPage: boolean }>(
      `/catalog/genre/${encodeURIComponent(genre)}?${params.toString()}`
    );
  },

  getDetail(id: string, lang: ProviderLang) {
    return request<EnrichedAnimeDetail>(`/catalog/anime/${encodeURIComponent(id)}?lang=${lang}`);
  },

  getJikanMetadata(id: string, title?: string) {
    const qs = title ? `?title=${encodeURIComponent(title)}` : '';
    return request<JikanMetadata>(`/catalog/anime/${encodeURIComponent(id)}/jikan${qs}`);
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

  getMoviesCatalog(page = 1, type?: string, genre?: string) {
    const params = new URLSearchParams({ page: String(page) });
    if (type && (type === 'movie' || type === 'series')) params.set('type', type);
    if (genre && genre.trim()) params.set('genre', genre.trim());
    return request<{ items: MovieItem[] }>(`/movies/catalog?${params.toString()}`);
  },

  searchMovies(q: string) {
    return request<{ results: MovieItem[] }>(`/movies/search?q=${encodeURIComponent(q)}`);
  },

  getMovieInfo(url: string) {
    return request<MovieDetail>(`/movies/info?url=${encodeURIComponent(url)}`);
  },

  getPersonFilmography(name: string) {
    return request<{ name: string; photo: string; items: MovieItem[] }>(
      `/movies/person?name=${encodeURIComponent(name)}`
    );
  },

  getMovieServers(url: string, season?: number, episode?: number) {
    const params = new URLSearchParams({ url });
    if (season) params.set('season', String(season));
    if (episode) params.set('episode', String(episode));
    return request<{ sources: MovieServerSource[] }>(`/movies/servers?${params.toString()}`);
  },

  getNotifications() {
    return request<{
      unreadCount: number;
      items: Array<{
        id: string;
        animeId: string;
        title: string;
        episode: number;
        message: string;
        createdAt: string;
        read: boolean;
      }>;
      tracked: Array<{ animeId: string; title: string; lastKnownEpisode: number; addedAt: string }>;
    }>('/notifications');
  },

  trackAnime(animeId: string, title: string, lastKnownEpisode = 0) {
    return request('/notifications/track', {
      method: 'POST',
      body: JSON.stringify({ animeId, title, lastKnownEpisode }),
    });
  },

  untrackAnime(animeId: string) {
    return request(`/notifications/track/${encodeURIComponent(animeId)}`, {
      method: 'DELETE',
    });
  },

  checkReleases() {
    return request<{ checked: number; newNotifications: number }>('/notifications/check', {
      method: 'POST',
      body: '{}',
    });
  },

  markNotificationsRead() {
    return request<{ ok: boolean }>('/notifications/read-all', {
      method: 'POST',
      body: '{}',
    });
  },
};
