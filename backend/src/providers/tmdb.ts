import { config } from '../config.ts';
import { cacheService } from '../services/cache.ts';
import type { MovieDetail, MovieItem, MovieSeason } from './peliapi.ts';

const TMDB_BASE = 'https://api.themoviedb.org/3';
const TMDB_IMG = 'https://image.tmdb.org/t/p/w500';

const MOVIE_GENRE_IDS: Record<string, number> = {
  accion: 28,
  action: 28,
  aventura: 12,
  adventure: 12,
  animacion: 16,
  animation: 16,
  comedia: 35,
  comedy: 35,
  crimen: 80,
  crime: 80,
  documental: 99,
  documentary: 99,
  drama: 18,
  familia: 10751,
  family: 10751,
  fantasia: 14,
  fantasy: 14,
  historia: 36,
  history: 36,
  terror: 27,
  horror: 27,
  musica: 10402,
  music: 10402,
  misterio: 9648,
  mystery: 9648,
  romance: 10749,
  'ciencia-ficcion': 878,
  'sci-fi': 878,
  suspenso: 53,
  thriller: 53,
  belica: 10752,
  war: 10752,
};

const TV_GENRE_IDS: Record<string, number> = {
  accion: 10759,
  action: 10759,
  aventura: 10759,
  adventure: 10759,
  animacion: 16,
  animation: 16,
  comedia: 35,
  comedy: 35,
  crimen: 80,
  crime: 80,
  documental: 99,
  documentary: 99,
  drama: 18,
  familia: 10751,
  family: 10751,
  fantasia: 10765,
  fantasy: 10765,
  misterio: 9648,
  mystery: 9648,
  'ciencia-ficcion': 10765,
  'sci-fi': 10765,
  belica: 10768,
  war: 10768,
};

interface TmdbListResult {
  id: number;
  media_type?: 'movie' | 'tv' | 'person';
  title?: string;
  name?: string;
  poster_path?: string | null;
  release_date?: string;
  first_air_date?: string;
}

async function tmdbFetch<T>(path: string, params: Record<string, string> = {}): Promise<T | null> {
  const key = config.tmdbApiKey;
  if (!key) return null;

  const qs = new URLSearchParams({ language: 'es-MX', ...params });
  const isBearer = key.length > 40 || key.includes('.');
  if (!isBearer) {
    qs.set('api_key', key);
  }

  try {
    const res = await fetch(`${TMDB_BASE}${path}?${qs.toString()}`, {
      headers: isBearer ? { Authorization: `Bearer ${key}` } : undefined,
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  }
}

function mapTmdbItem(item: TmdbListResult, forcedType?: 'movie' | 'tv'): MovieItem | null {
  const kind = forcedType ?? (item.media_type === 'tv' ? 'tv' : item.media_type === 'movie' ? 'movie' : null);
  if (!kind || !item.poster_path) return null;
  const isSeries = kind === 'tv';
  const rawDate = isSeries ? item.first_air_date : item.release_date;
  return {
    id: `tmdb-${kind}-${item.id}`,
    title: (isSeries ? item.name : item.title) || 'Sin título',
    poster: `${TMDB_IMG}${item.poster_path}`,
    url: `tmdb://${kind}/${item.id}`,
    type: isSeries ? 'Serie' : 'Película',
    year: rawDate ? rawDate.slice(0, 4) : null,
    provider: 'tmdb',
  };
}

export const tmdbProvider = {
  isEnabled(): boolean {
    return Boolean(config.tmdbApiKey);
  },

  async getCatalog(page = 1, type?: string, genre?: string): Promise<MovieItem[]> {
    if (!this.isEnabled()) return [];
    const gKey = genre?.trim().toLowerCase() ?? '';
    const wantMovies = !type || type === 'movie';
    const wantSeries = !type || type === 'series';

    const movieParams: Record<string, string> = {
      page: String(page),
      sort_by: 'popularity.desc',
    };
    if (gKey && MOVIE_GENRE_IDS[gKey]) {
      movieParams.with_genres = String(MOVIE_GENRE_IDS[gKey]);
    }

    const tvParams: Record<string, string> = {
      page: String(page),
      sort_by: 'popularity.desc',
    };
    if (gKey && TV_GENRE_IDS[gKey]) {
      tvParams.with_genres = String(TV_GENRE_IDS[gKey]);
    }

    const [mRes, tRes] = await Promise.all([
      wantMovies ? tmdbFetch<{ results?: TmdbListResult[] }>('/discover/movie', movieParams) : Promise.resolve(null),
      wantSeries ? tmdbFetch<{ results?: TmdbListResult[] }>('/discover/tv', tvParams) : Promise.resolve(null),
    ]);

    const movies = (mRes?.results ?? [])
      .map((r) => mapTmdbItem(r, 'movie'))
      .filter((x): x is MovieItem => Boolean(x));
    const series = (tRes?.results ?? [])
      .map((r) => mapTmdbItem(r, 'tv'))
      .filter((x): x is MovieItem => Boolean(x));

    if (wantMovies && wantSeries) {
      const merged: MovieItem[] = [];
      const max = Math.max(movies.length, series.length);
      for (let i = 0; i < max; i++) {
        if (movies[i]) merged.push(movies[i]);
        if (series[i]) merged.push(series[i]);
      }
      return merged;
    }

    return [...movies, ...series];
  },

  async search(q: string): Promise<MovieItem[]> {
    if (!this.isEnabled()) return [];
    const [p1, p2] = await Promise.all([
      tmdbFetch<{ results?: TmdbListResult[] }>('/search/multi', { query: q, page: '1' }),
      tmdbFetch<{ results?: TmdbListResult[] }>('/search/multi', { query: q, page: '2' }),
    ]);

    const seen = new Set<string>();
    const results: MovieItem[] = [];
    for (const raw of [...(p1?.results ?? []), ...(p2?.results ?? [])]) {
      const item = mapTmdbItem(raw);
      if (!item || seen.has(item.id)) continue;
      seen.add(item.id);
      results.push(item);
    }
    return results;
  },

  async getPersonCredits(name: string): Promise<{
    name: string;
    photo: string;
    items: MovieItem[];
  }> {
    if (!this.isEnabled()) return { name, photo: '', items: [] };
    const cacheKey = `tmdb:person:v2:${name.trim().toLowerCase()}`;
    const cached = await cacheService.getJson<{ name: string; photo: string; items: MovieItem[] }>(cacheKey);
    if (cached) return cached;

    const search = await tmdbFetch<{
      results?: Array<{ id: number; name: string; profile_path?: string | null }>;
    }>('/search/person', { query: name.trim(), page: '1' });

    const person = search?.results?.[0];
    if (!person?.id) return { name, photo: '', items: [] };

    const credits = await tmdbFetch<{
      cast?: Array<TmdbListResult & { genre_ids?: number[]; popularity?: number; vote_count?: number }>;
      crew?: Array<TmdbListResult & { genre_ids?: number[]; job?: string; popularity?: number; vote_count?: number }>;
    }>(`/person/${person.id}/combined_credits`);

    // Filter out talk shows (10767) and news (10763) so real movies & scripted series come first
    const isTalkOrNews = (g?: number[]) =>
      Array.isArray(g) && (g.includes(10767) || g.includes(10763));

    const rawAll = [
      ...(credits?.cast ?? []),
      ...(credits?.crew ?? []).filter((c) => c.job === 'Director'),
    ]
      .filter((c) => !isTalkOrNews(c.genre_ids))
      .sort((a, b) => (b.vote_count ?? 0) - (a.vote_count ?? 0));

    const seen = new Set<string>();
    const items: MovieItem[] = [];
    for (const raw of rawAll) {
      const mapped = mapTmdbItem(raw);
      if (!mapped || seen.has(mapped.id)) continue;
      seen.add(mapped.id);
      items.push(mapped);
      if (items.length >= 100) break;
    }

    const result = {
      name: person.name || name,
      photo: person.profile_path ? `${TMDB_IMG}${person.profile_path}` : '',
      items,
    };
    await cacheService.setJson(cacheKey, result, 3600);
    return result;
  },

  async resolveImdbId(tmdbUrl: string): Promise<string | null> {
    const match = tmdbUrl.match(/^tmdb:\/\/(movie|tv)\/(\d+)$/);
    if (!match) return null;
    const [, kind, id] = match;
    const cacheKey = `tmdb:imdb:${kind}:${id}`;
    const cached = await cacheService.getJson<{ id: string }>(cacheKey);
    if (cached?.id) return cached.id;

    const data = await tmdbFetch<{ imdb_id?: string | null }>(`/${kind}/${id}/external_ids`);
    if (!data?.imdb_id) return null;
    await cacheService.setJson(cacheKey, { id: data.imdb_id }, 24 * 3600);
    return data.imdb_id;
  },

  async getInfo(tmdbUrl: string): Promise<MovieDetail | null> {
    const match = tmdbUrl.match(/^tmdb:\/\/(movie|tv)\/(\d+)$/);
    if (!match || !this.isEnabled()) return null;
    const [, kind, id] = match;
    const isSeries = kind === 'tv';

    type TmdbDetailRaw = {
      id: number;
      title?: string;
      name?: string;
      overview?: string;
      poster_path?: string | null;
      release_date?: string;
      first_air_date?: string;
      vote_average?: number;
      runtime?: number;
      episode_run_time?: number[];
      genres?: Array<{ name: string }>;
      belongs_to_collection?: { id: number; name: string } | null;
      seasons?: Array<{ season_number: number; name: string; episode_count: number }>;
      credits?: {
        cast?: Array<{ name: string }>;
        crew?: Array<{ name: string; job: string }>;
      };
      external_ids?: { imdb_id?: string | null };
    };

    const raw = await tmdbFetch<TmdbDetailRaw>(`/${kind}/${id}`, {
      append_to_response: 'credits,external_ids',
    });
    if (!raw) return null;

    if (raw.external_ids?.imdb_id) {
      await cacheService.setJson(`tmdb:imdb:${kind}:${id}`, { id: raw.external_ids.imdb_id }, 24 * 3600);
    }

    // Official Saga / Collection for movies (100% accurate, zero unrelated titles)
    let related: MovieItem[] = [];
    if (!isSeries && raw.belongs_to_collection?.id) {
      const col = await tmdbFetch<{ parts?: TmdbListResult[] }>(
        `/collection/${raw.belongs_to_collection.id}`
      );
      related = (col?.parts ?? [])
        .filter((p) => p.id !== raw.id && Boolean(p.poster_path))
        .map((p) => mapTmdbItem(p, 'movie'))
        .filter((x): x is MovieItem => Boolean(x))
        .sort((a, b) => Number(a.year || 9999) - Number(b.year || 9999));
    }

    // Seasons & Episodes in Spanish for TV series
    let seasons: MovieSeason[] = [];
    if (isSeries && Array.isArray(raw.seasons)) {
      const validSeasons = raw.seasons
        .filter((s) => s.season_number > 0)
        .slice(0, 15);
      const seasonDetails = await Promise.all(
        validSeasons.map((s) =>
          tmdbFetch<{
            season_number: number;
            name?: string;
            episodes?: Array<{ episode_number: number; name?: string }>;
          }>(`/tv/${id}/season/${s.season_number}`)
        )
      );
      seasons = seasonDetails
        .filter((sd): sd is NonNullable<typeof sd> => Boolean(sd && sd.episodes?.length))
        .map((sd) => ({
          number: sd.season_number,
          name: sd.name?.trim() || `Temporada ${sd.season_number}`,
          episodes: (sd.episodes ?? []).map((ep) => ({
            number: ep.episode_number,
            title: ep.name?.trim() || `Episodio ${ep.episode_number}`,
            season: sd.season_number,
          })),
        }))
        .sort((a, b) => a.number - b.number);
    }

    const directors = (raw.credits?.crew ?? [])
      .filter((c) => c.job === 'Director')
      .map((c) => c.name)
      .slice(0, 4);
    const cast = (raw.credits?.cast ?? []).map((c) => c.name).slice(0, 10);
    const runtimeMin = isSeries ? raw.episode_run_time?.[0] : raw.runtime;

    return {
      id: `tmdb-${kind}-${raw.id}`,
      title: (isSeries ? raw.name : raw.title) || 'Sin título',
      poster: raw.poster_path ? `${TMDB_IMG}${raw.poster_path}` : '',
      url: tmdbUrl,
      type: isSeries ? 'Serie' : 'Película',
      year: (isSeries ? raw.first_air_date : raw.release_date)?.slice(0, 4) ?? null,
      provider: 'tmdb',
      synopsis: raw.overview?.trim() || 'Sinopsis no disponible en español.',
      rating: raw.vote_average ? raw.vote_average.toFixed(1) : null,
      runtime: runtimeMin ? `${runtimeMin} min` : null,
      genres: (raw.genres ?? []).map((g) => g.name),
      cast,
      directors,
      isSeries,
      seasons,
      servers: [],
      related,
    };
  },
};
