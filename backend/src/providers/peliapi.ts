import { config } from '../config.ts';
import { cacheService } from '../services/cache.ts';
import { tmdbProvider } from './tmdb.ts';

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

interface RawPeliItem {
  id?: string;
  slug?: string;
  url?: string;
  title?: string;
  name?: string;
  poster?: string;
  image?: string;
  type?: string;
  year?: string | number | null;
  provider?: string;
}

interface CinemetaItem {
  id: string;
  type: 'movie' | 'series';
  name: string;
  poster?: string;
  background?: string;
  description?: string;
  releaseInfo?: string;
  year?: string | number;
  runtime?: string;
  imdbRating?: string;
  genres?: string[];
  cast?: string[];
  director?: string[];
  videos?: Array<{
    id?: string;
    title?: string;
    name?: string;
    season?: number;
    episode?: number;
  }>;
}

interface TvMazeShow {
  id: number;
  name: string;
  summary?: string | null;
  genres?: string[];
  premiered?: string | null;
  rating?: { average?: number | null };
  weight?: number;
  image?: { medium?: string; original?: string } | null;
  externals?: { imdb?: string | null };
  _embedded?: {
    episodes?: Array<{
      id: number;
      name: string;
      season: number;
      number: number;
    }>;
  };
}

const CINEMETA_BASE = 'https://v3-cinemeta.strem.io';

const GENRE_MAP_CINEMETA: Record<string, string> = {
  accion: 'Action',
  action: 'Action',
  aventura: 'Adventure',
  adventure: 'Adventure',
  animacion: 'Animation',
  animation: 'Animation',
  comedia: 'Comedy',
  comedy: 'Comedy',
  crimen: 'Crime',
  crime: 'Crime',
  documental: 'Documentary',
  documentary: 'Documentary',
  drama: 'Drama',
  familia: 'Family',
  family: 'Family',
  fantasia: 'Fantasy',
  fantasy: 'Fantasy',
  historia: 'History',
  history: 'History',
  terror: 'Horror',
  horror: 'Horror',
  musica: 'Music',
  music: 'Music',
  misterio: 'Mystery',
  mystery: 'Mystery',
  romance: 'Romance',
  'ciencia-ficcion': 'Sci-Fi',
  'sci-fi': 'Sci-Fi',
  suspenso: 'Thriller',
  thriller: 'Thriller',
  belica: 'War',
  war: 'War',
};

const GENRE_ES_LABELS: Record<string, string> = {
  action: 'Acción',
  adventure: 'Aventura',
  animation: 'Animación',
  biography: 'Biografía',
  comedy: 'Comedia',
  crime: 'Crimen',
  documentary: 'Documental',
  drama: 'Drama',
  family: 'Familia',
  fantasy: 'Fantasía',
  history: 'Historia',
  horror: 'Terror',
  music: 'Música',
  musical: 'Musical',
  mystery: 'Misterio',
  romance: 'Romance',
  'sci-fi': 'Ciencia Ficción',
  'science fiction': 'Ciencia Ficción',
  sport: 'Deportes',
  thriller: 'Suspenso',
  war: 'Bélica',
  western: 'Western',
};

function translateGenre(g: string): string {
  return GENRE_ES_LABELS[g.trim().toLowerCase()] ?? g;
}

async function translateToSpanish(text: string): Promise<string> {
  const clean = text.trim();
  if (!clean) return '';
  const snippet = clean.slice(0, 1500);
  try {
    const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=en&tl=es&dt=t&q=${encodeURIComponent(snippet)}`;
    const res = await fetch(url, { signal: AbortSignal.timeout(6000) });
    if (res.ok) {
      const data = (await res.json()) as [[string, string][]];
      const translated = data[0]?.map((seg) => seg[0]).join('');
      if (translated) return translated;
    }
  } catch {
    // fallback below
  }
  return clean;
}

const GENERIC_STOPWORDS = new Set([
  'the', 'a', 'an', 'of', 'in', 'on', 'at', 'to', 'for', 'and', 'or', 'you', 'we', 'i',
  'my', 'your', 'our', 'can', 'will', 'are', 'is', 'was', 'be', 'do', 'not', 'no', 'all',
  'el', 'la', 'los', 'las', 'un', 'una', 'de', 'del', 'en', 'y', 'o', 'por', 'para',
]);

async function getRelatedTimeline(title: string, currentId: string): Promise<MovieItem[]> {
  // Strip subtitle / sequel suffix to get the franchise stem
  const stem = title
    .replace(/:\s.*$/, '')
    .replace(/\s+[-–—]\s.*$/, '')
    .replace(/\s+(Part|Parte|Vol\.?|Volume|Chapter|Capítulo|Episode|Episodio)\s+\w+$/i, '')
    .replace(/\s+\d+$/, '')
    .trim();

  // Extract meaningful (non-stopword) tokens from the stem
  const meaningful = stem
    .toLowerCase()
    .replace(/[^a-z0-9áéíóúñ\s]/gi, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 3 && !GENERIC_STOPWORDS.has(w));

  if (meaningful.length === 0) return [];

  // Use the full stem if concise (<= 3 words), otherwise only if it has a strong franchise prefix
  const query = stem.split(/\s+/).length <= 3 ? stem : meaningful.slice(0, 2).join(' ');
  if (query.length < 4) return [];

  const matches = await getCinemetaSearch(query);
  const normalizedStem = stem.toLowerCase().trim();

  return matches
    .filter((m) => {
      if (m.id === currentId || !m.year) return false;
      const cand = m.title.toLowerCase();
      // Must either contain the full franchise stem OR all meaningful tokens from the query
      if (cand.includes(normalizedStem)) return true;
      const queryTokens = query
        .toLowerCase()
        .replace(/[^a-z0-9áéíóúñ\s]/gi, ' ')
        .split(/\s+/)
        .filter((w) => w.length >= 3 && !GENERIC_STOPWORDS.has(w));
      return (
        queryTokens.length > 0 &&
        queryTokens.every((tok) => new RegExp(`\\b${tok}\\b`, 'i').test(cand))
      );
    })
    .sort((a, b) => Number(a.year || 0) - Number(b.year || 0))
    .slice(0, 12);
}

function stripHtml(html?: string | null): string {
  if (!html) return '';
  return html.replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();
}

function cleanTitle(raw: string): string {
  return raw
    .replace(/^VER\s+/i, '')
    .replace(/\s+Online\s+Gratis\s+HD$/i, '')
    .replace(/\s+Online\s+HD$/i, '')
    .trim();
}

function mapMovie(item: RawPeliItem, idx: number): MovieItem {
  const url = item.url || item.slug || '';
  return {
    id: item.id || item.slug || `peli-${idx}`,
    title: cleanTitle(item.title || item.name || 'Sin título'),
    poster: item.poster || item.image || '',
    url,
    type: item.type || 'Película',
    year: item.year ? String(item.year) : null,
    provider: item.provider || 'pelisplus',
  };
}

function mapCinemetaToItem(item: CinemetaItem): MovieItem {
  const isSeries = item.type === 'series';
  const yearMatch = String(item.releaseInfo || item.year || '').match(/\d{4}/);
  return {
    id: `imdb-${item.id}`,
    title: item.name,
    poster: item.poster || `https://images.metahub.space/poster/medium/${item.id}/img`,
    url: isSeries ? `imdb://tv/${item.id}` : `imdb://movie/${item.id}`,
    type: isSeries ? 'Serie' : 'Película',
    year: yearMatch ? yearMatch[0] : null,
    provider: 'cinemeta',
  };
}

function mapCinemetaToDetail(meta: CinemetaItem): MovieDetail {
  const isSeries = meta.type === 'series';
  const yearMatch = String(meta.releaseInfo || meta.year || '').match(/\d{4}/);

  const seasonsMap = new Map<number, MovieEpisode[]>();
  if (isSeries && Array.isArray(meta.videos)) {
    for (const v of meta.videos) {
      const sNum = Number(v.season);
      const eNum = Number(v.episode);
      if (!sNum || sNum <= 0 || !eNum || eNum <= 0) continue;
      if (!seasonsMap.has(sNum)) seasonsMap.set(sNum, []);
      seasonsMap.get(sNum)!.push({
        number: eNum,
        title: (v.title || v.name || `Episodio ${eNum}`).trim(),
        season: sNum,
      });
    }
  }

  const seasons: MovieSeason[] = Array.from(seasonsMap.entries())
    .sort((a, b) => a[0] - b[0])
    .map(([sNum, eps]) => ({
      number: sNum,
      name: `Temporada ${sNum}`,
      episodes: eps.sort((a, b) => a.number - b.number),
    }));

  return {
    id: `imdb-${meta.id}`,
    title: meta.name,
    poster: meta.poster || `https://images.metahub.space/poster/medium/${meta.id}/img`,
    url: isSeries ? `imdb://tv/${meta.id}` : `imdb://movie/${meta.id}`,
    type: isSeries ? 'Serie' : 'Película',
    year: yearMatch ? yearMatch[0] : null,
    provider: 'cinemeta',
    synopsis: meta.description?.trim() || 'Sinopsis no disponible.',
    rating: meta.imdbRating ? String(meta.imdbRating) : null,
    runtime: meta.runtime || null,
    genres: Array.isArray(meta.genres) ? meta.genres.map(translateGenre) : [],
    cast: Array.isArray(meta.cast) ? meta.cast.slice(0, 10) : [],
    directors: Array.isArray(meta.director) ? meta.director : [],
    isSeries,
    seasons,
    servers: isSeries ? [] : buildImdbMirrors(meta.id, false, 1, 1),
  };
}

function mapTvMazeShowToDetail(show: TvMazeShow): MovieDetail {
  const seasonsMap = new Map<number, MovieEpisode[]>();
  for (const ep of show._embedded?.episodes ?? []) {
    const sNum = Number(ep.season) || 1;
    const eNum = Number(ep.number) || 1;
    if (!seasonsMap.has(sNum)) seasonsMap.set(sNum, []);
    seasonsMap.get(sNum)!.push({
      number: eNum,
      title: ep.name || `Episodio ${eNum}`,
      season: sNum,
    });
  }

  const seasons: MovieSeason[] = Array.from(seasonsMap.entries())
    .sort((a, b) => a[0] - b[0])
    .map(([sNum, eps]) => ({
      number: sNum,
      name: `Temporada ${sNum}`,
      episodes: eps.sort((a, b) => a.number - b.number),
    }));

  return {
    id: `tvmaze-${show.id}`,
    title: show.name,
    poster: show.image?.original || show.image?.medium || '',
    url: `tvmaze://show/${show.id}`,
    type: 'Serie',
    year: show.premiered ? show.premiered.slice(0, 4) : null,
    provider: 'tvmaze',
    synopsis: stripHtml(show.summary) || 'Sinopsis no disponible.',
    rating: show.rating?.average ? String(show.rating.average) : null,
    genres: show.genres ?? [],
    cast: [],
    directors: [],
    isSeries: true,
    seasons,
    servers: [],
  };
}

async function fetchJson<T>(path: string, timeoutMs = 4500): Promise<T> {
  const res = await fetch(`${config.peliApiUrl}${path}`, {
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!res.ok) {
    throw new Error(`peli-api error (${res.status}) on ${path}`);
  }
  return (await res.json()) as T;
}

async function fetchExternalJson<T>(url: string, timeoutMs = 8000): Promise<T | null> {
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(timeoutMs) });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  }
}

async function resolveImdbId(slug: string, isSeries: boolean): Promise<string | null> {
  if (/^tt\d+$/i.test(slug)) return slug;
  const cleanQuery = slug.replace(/-/g, ' ').trim();
  if (!cleanQuery) return null;
  const cacheKey = `imdb:${isSeries ? 'tv' : 'movie'}:${cleanQuery.toLowerCase()}`;
  const cached = await cacheService.getJson<{ id: string }>(cacheKey);
  if (cached?.id) return cached.id;

  const data = await fetchExternalJson<{
    d?: Array<{ id?: string; qid?: string }>;
  }>(`https://v3.sg.media-imdb.com/suggestion/x/${encodeURIComponent(cleanQuery)}.json`);

  const items = (data?.d ?? []).filter((x) => x.id?.startsWith('tt'));
  const preferred = isSeries
    ? items.find((x) => x.qid === 'tvSeries' || x.qid === 'tvMiniSeries') ?? items[0]
    : items.find((x) => x.qid === 'movie') ?? items[0];
  if (!preferred?.id) return null;
  await cacheService.setJson(cacheKey, { id: preferred.id }, 24 * 3600);
  return preferred.id;
}

function buildEmbed69Source(
  imdbId: string,
  isSeries: boolean,
  season: number,
  episode: number
): MovieServerSource {
  if (isSeries) {
    const epPad = String(episode).padStart(2, '0');
    return {
      url: `https://embed69.org/f/${imdbId}-${season}x${epPad}`,
      quality: `Latino/ES · T${season} E${episode}`,
      isM3U8: false,
    };
  }
  return {
    url: `https://embed69.org/f/${imdbId}`,
    quality: 'Latino/ES · HD',
    isM3U8: false,
  };
}

function buildTmdbMirrors(
  tmdbId: string,
  isSeries: boolean,
  season: number,
  episode: number,
  imdbId?: string | null
): MovieServerSource[] {
  const latam = imdbId ? [buildEmbed69Source(imdbId, isSeries, season, episode)] : [];
  if (isSeries) {
    return [
      ...latam,
      {
        url: `https://vidlink.pro/tv/${tmdbId}/${season}/${episode}`,
        quality: `VidLink · T${season} E${episode}`,
        isM3U8: false,
      },
      {
        url: `https://player.videasy.net/tv/${tmdbId}/${season}/${episode}`,
        quality: `Videasy · T${season} E${episode}`,
        isM3U8: false,
      },
      {
        url: `https://www.2embed.cc/embedtv/${tmdbId}&s=${season}&e=${episode}`,
        quality: `2Embed · T${season} E${episode}`,
        isM3U8: false,
      },
      {
        url: `https://vidsrc.me/embed/tv?tmdb=${tmdbId}&season=${season}&episode=${episode}`,
        quality: `VidSrc · T${season} E${episode}`,
        isM3U8: false,
      },
      {
        url: `https://multiembed.mov/?video_id=${tmdbId}&tmdb=1&s=${season}&e=${episode}`,
        quality: `SuperEmbed · T${season} E${episode}`,
        isM3U8: false,
      },
    ];
  }
  return [
    ...latam,
    {
      url: `https://vidlink.pro/movie/${tmdbId}`,
      quality: 'VidLink · HD',
      isM3U8: false,
    },
    {
      url: `https://player.videasy.net/movie/${tmdbId}`,
      quality: 'Videasy · HD',
      isM3U8: false,
    },
    {
      url: `https://www.2embed.cc/embed/${tmdbId}`,
      quality: '2Embed · HD',
      isM3U8: false,
    },
    {
      url: `https://vidsrc.me/embed/movie?tmdb=${tmdbId}`,
      quality: 'VidSrc · HD',
      isM3U8: false,
    },
    {
      url: `https://multiembed.mov/?video_id=${tmdbId}&tmdb=1`,
      quality: 'SuperEmbed · HD',
      isM3U8: false,
    },
  ];
}

function buildImdbMirrors(
  imdbId: string,
  isSeries: boolean,
  season: number,
  episode: number
): MovieServerSource[] {
  if (isSeries) {
    return [
      {
        url: `https://vidsrc.me/embed/tv?imdb=${imdbId}&season=${season}&episode=${episode}`,
        quality: `VidSrc · T${season} E${episode}`,
        isM3U8: false,
      },
      {
        url: `https://www.2embed.cc/embedtv/${imdbId}&s=${season}&e=${episode}`,
        quality: `2Embed · T${season} E${episode}`,
        isM3U8: false,
      },
      {
        url: `https://multiembed.mov/?video_id=${imdbId}&s=${season}&e=${episode}`,
        quality: `SuperEmbed · T${season} E${episode}`,
        isM3U8: false,
      },
    ];
  }
  return [
    {
      url: `https://vidsrc.me/embed/movie?imdb=${imdbId}`,
      quality: 'VidSrc · HD',
      isM3U8: false,
    },
    {
      url: `https://www.2embed.cc/embed/${imdbId}`,
      quality: '2Embed · HD',
      isM3U8: false,
    },
    {
      url: `https://multiembed.mov/?video_id=${imdbId}`,
      quality: 'SuperEmbed · HD',
      isM3U8: false,
    },
  ];
}

async function getCinemetaCatalog(
  page: number,
  type?: string,
  genre?: string
): Promise<MovieItem[]> {
  const mappedGenre = genre
    ? GENRE_MAP_CINEMETA[genre.toLowerCase()] ?? genre
    : '';
  const skip = (Math.max(1, page) - 1) * 20;

  const extraParts: string[] = [];
  if (mappedGenre) extraParts.push(`genre=${encodeURIComponent(mappedGenre)}`);
  if (skip > 0) extraParts.push(`skip=${skip}`);
  const extraPath = extraParts.length > 0 ? `/${extraParts.join('&')}` : '';

  const wantMovies = !type || type === 'movie';
  const wantSeries = !type || type === 'series';

  const [moviesRes, seriesRes] = await Promise.all([
    wantMovies
      ? fetchExternalJson<{ metas?: CinemetaItem[] }>(
          `${CINEMETA_BASE}/catalog/movie/top${extraPath}.json`
        )
      : Promise.resolve(null),
    wantSeries
      ? fetchExternalJson<{ metas?: CinemetaItem[] }>(
          `${CINEMETA_BASE}/catalog/series/top${extraPath}.json`
        )
      : Promise.resolve(null),
  ]);

  const movies = (moviesRes?.metas ?? [])
    .slice(0, wantSeries ? 15 : 24)
    .map((m) => mapCinemetaToItem({ ...m, type: 'movie' }));
  const series = (seriesRes?.metas ?? [])
    .slice(0, wantMovies ? 15 : 24)
    .map((s) => mapCinemetaToItem({ ...s, type: 'series' }));

  // Interleave movies and series when showing both
  if (wantMovies && wantSeries) {
    const merged: MovieItem[] = [];
    const maxLen = Math.max(movies.length, series.length);
    for (let i = 0; i < maxLen; i++) {
      if (movies[i]) merged.push(movies[i]);
      if (series[i]) merged.push(series[i]);
    }
    return merged;
  }

  return [...movies, ...series];
}

async function getCinemetaSearch(q: string): Promise<MovieItem[]> {
  const encoded = encodeURIComponent(q);
  const [moviesRes, seriesRes] = await Promise.all([
    fetchExternalJson<{ metas?: CinemetaItem[] }>(
      `${CINEMETA_BASE}/catalog/movie/top/search=${encoded}.json`
    ),
    fetchExternalJson<{ metas?: CinemetaItem[] }>(
      `${CINEMETA_BASE}/catalog/series/top/search=${encoded}.json`
    ),
  ]);

  const results: MovieItem[] = [];
  const seen = new Set<string>();

  const movies = (moviesRes?.metas ?? []).map((m) =>
    mapCinemetaToItem({ ...m, type: 'movie' })
  );
  const series = (seriesRes?.metas ?? []).map((s) =>
    mapCinemetaToItem({ ...s, type: 'series' })
  );

  // Interleave movies and series so both are well represented (up to 60 results)
  const maxLen = Math.max(movies.length, series.length);
  for (let i = 0; i < maxLen && results.length < 60; i++) {
    for (const candidate of [movies[i], series[i]]) {
      if (!candidate) continue;
      if (seen.has(candidate.id)) continue;
      seen.add(candidate.id);
      results.push(candidate);
    }
  }

  return results;
}

export const peliApiProvider = {
  async getCatalog(page = 1, type?: string, genre?: string): Promise<{ items: MovieItem[] }> {
    const params = new URLSearchParams({ page: String(page) });
    if (type && (type === 'movie' || type === 'series')) params.set('type', type);
    if (genre && genre.trim()) params.set('genre', genre.trim().toLowerCase());
    const cacheKey = `movies:catalog:v3:${tmdbProvider.isEnabled() ? 'tmdb' : 'cinemeta'}:${params.toString()}`;
    const cached = await cacheService.getJson<{ items: MovieItem[] }>(cacheKey);
    if (cached && cached.items.length > 0) return cached;

    let items: MovieItem[] = [];
    if (tmdbProvider.isEnabled()) {
      items = await tmdbProvider.getCatalog(page, type, genre);
    }

    if (items.length === 0) {
      items = await getCinemetaCatalog(page, type, genre);
    }

    const result = { items };
    if (result.items.length > 0) {
      await cacheService.setJson(cacheKey, result, 300);
    }
    return result;
  },

  async search(q: string): Promise<{ results: MovieItem[] }> {
    const cacheKey = `movies:search:v3:${tmdbProvider.isEnabled() ? 'tmdb' : 'cinemeta'}:${q.toLowerCase()}`;
    const cached = await cacheService.getJson<{ results: MovieItem[] }>(cacheKey);
    if (cached && cached.results.length > 0) return cached;

    let results: MovieItem[] = [];
    if (tmdbProvider.isEnabled()) {
      results = await tmdbProvider.search(q);
    }
    if (results.length === 0) {
      results = await getCinemetaSearch(q);
    }

    if (results.length === 0) {
      try {
        const data = await fetchJson<{
          data?: RawPeliItem[] | { items?: RawPeliItem[]; results?: RawPeliItem[] };
          items?: RawPeliItem[];
          results?: RawPeliItem[];
        }>(`/api/v1/content/search?q=${encodeURIComponent(q)}`, 4500);
        const list = Array.isArray(data.data)
          ? data.data
          : data.data?.items ?? data.data?.results ?? data.items ?? data.results ?? [];
        results = list.map(mapMovie);
      } catch {
        results = [];
      }
    }

    if (results.length > 0) {
      await cacheService.setJson(cacheKey, { results }, 300);
    }
    return { results };
  },

  async getInfo(urlOrSlug: string): Promise<MovieDetail> {
    const cacheKey = `movies:info:v5:${urlOrSlug}`;
    const cached = await cacheService.getJson<MovieDetail>(cacheKey);
    if (cached) return cached;

    // 0. TMDB URL (official Spanish metadata, HD posters, official Saga collections, and seasons)
    if (urlOrSlug.startsWith('tmdb://')) {
      const tmdbDetail = await tmdbProvider.getInfo(urlOrSlug);
      if (tmdbDetail) {
        await cacheService.setJson(cacheKey, tmdbDetail, 600);
        return tmdbDetail;
      }
    }

    // 1. IMDb Movie or Series URL -> Cinemeta full metadata (synopsis, rating, genres, seasons/episodes)
    if (urlOrSlug.startsWith('imdb://movie/') || urlOrSlug.startsWith('imdb://tv/')) {
      const isSeries = urlOrSlug.startsWith('imdb://tv/');
      const imdbId = urlOrSlug.replace(/^imdb:\/\/(movie|tv)\//, '').trim();
      const metaType = isSeries ? 'series' : 'movie';
      const res = await fetchExternalJson<{ meta?: CinemetaItem }>(
        `${CINEMETA_BASE}/meta/${metaType}/${encodeURIComponent(imdbId)}.json`
      );
      if (res?.meta) {
        const detail = mapCinemetaToDetail({ ...res.meta, id: imdbId, type: metaType });
        const [esSynopsis, related] = await Promise.all([
          detail.synopsis && detail.synopsis !== 'Sinopsis no disponible.'
            ? translateToSpanish(detail.synopsis)
            : Promise.resolve(detail.synopsis),
          getRelatedTimeline(detail.title, detail.id),
        ]);
        detail.synopsis = esSynopsis;
        detail.related = related;
        await cacheService.setJson(cacheKey, detail, 600);
        return detail;
      }

      // Secondary fallback for series via TVMaze
      if (isSeries) {
        const show = await fetchExternalJson<TvMazeShow>(
          `https://api.tvmaze.com/lookup/shows?imdb=${encodeURIComponent(imdbId)}`
        );
        if (show?.id) {
          const fullShow = await fetchExternalJson<TvMazeShow>(
            `https://api.tvmaze.com/shows/${show.id}?embed=episodes`
          );
          if (fullShow) {
            const detail = mapTvMazeShowToDetail(fullShow);
            detail.url = urlOrSlug;
            await cacheService.setJson(cacheKey, detail, 600);
            return detail;
          }
        }
      }

      return {
        id: `imdb-${imdbId}`,
        title: '',
        poster: `https://images.metahub.space/poster/medium/${imdbId}/img`,
        url: urlOrSlug,
        type: isSeries ? 'Serie' : 'Película',
        year: null,
        provider: 'cinemeta',
        synopsis: 'Sinopsis no disponible en este momento. Pulsa para reproducir con los servidores disponibles.',
        genres: [],
        cast: [],
        directors: [],
        isSeries,
        seasons: [],
        servers: isSeries ? [] : buildImdbMirrors(imdbId, false, 1, 1),
      };
    }

    // 2. TVMaze show URL
    if (urlOrSlug.startsWith('tvmaze://show/')) {
      const showId = urlOrSlug.replace('tvmaze://show/', '').trim();
      const show = await fetchExternalJson<TvMazeShow>(
        `https://api.tvmaze.com/shows/${encodeURIComponent(showId)}?embed=episodes`
      );
      if (show) {
        const detail = mapTvMazeShowToDetail(show);
        await cacheService.setJson(cacheKey, detail, 600);
        return detail;
      }
    }

    // 3. Standard peli-api URL/slug
    const isSeries = /\/serie\//i.test(urlOrSlug);
    const slug = urlOrSlug
      .replace(/^https?:\/\/[^/]+\/(pelicula|serie|anime)\//i, '')
      .replace(/\/+$/, '');

    const imdbId = await resolveImdbId(slug, isSeries);
    if (imdbId) {
      const metaType = isSeries ? 'series' : 'movie';
      const res = await fetchExternalJson<{ meta?: CinemetaItem }>(
        `${CINEMETA_BASE}/meta/${metaType}/${encodeURIComponent(imdbId)}.json`
      );
      if (res?.meta) {
        const detail = mapCinemetaToDetail({ ...res.meta, id: imdbId, type: metaType });
        detail.url = urlOrSlug;
        await cacheService.setJson(cacheKey, detail, 600);
        return detail;
      }
    }

    return {
      id: slug,
      title: cleanTitle(slug.replace(/-/g, ' ')),
      poster: '',
      url: urlOrSlug,
      type: isSeries ? 'Serie' : 'Película',
      year: null,
      provider: 'pelisplus',
      synopsis: 'Sinopsis no disponible en este momento.',
      genres: [],
      cast: [],
      directors: [],
      isSeries,
      seasons: [],
      servers: [],
    };
  },

  async getServers(
    urlOrSlug: string,
    season = 1,
    episode = 1
  ): Promise<{ sources: MovieServerSource[] }> {
    const safeSeason = Math.max(1, Number(season) || 1);
    const safeEpisode = Math.max(1, Number(episode) || 1);

    if (urlOrSlug.startsWith('tmdb://')) {
      const match = urlOrSlug.match(/^tmdb:\/\/(movie|tv)\/(\d+)$/);
      const imdbId = await tmdbProvider.resolveImdbId(urlOrSlug);
      if (match) {
        const [, kind, tmdbId] = match;
        return {
          sources: buildTmdbMirrors(tmdbId, kind === 'tv', safeSeason, safeEpisode, imdbId),
        };
      }
      const isSeries = urlOrSlug.startsWith('tmdb://tv/');
      if (!imdbId) return { sources: [] };
      return { sources: buildImdbMirrors(imdbId, isSeries, safeSeason, safeEpisode) };
    }

    if (urlOrSlug.startsWith('imdb://movie/')) {
      const imdbId = urlOrSlug.replace('imdb://movie/', '').trim();
      return { sources: buildImdbMirrors(imdbId, false, 1, 1) };
    }
    if (urlOrSlug.startsWith('imdb://tv/')) {
      const imdbId = urlOrSlug.replace('imdb://tv/', '').trim();
      return { sources: buildImdbMirrors(imdbId, true, safeSeason, safeEpisode) };
    }

    if (urlOrSlug.startsWith('tvmaze://show/')) {
      const showId = urlOrSlug.replace('tvmaze://show/', '').trim();
      const cacheKey = `tvmaze:imdb:${showId}`;
      let imdbId = (await cacheService.getJson<{ id: string }>(cacheKey))?.id ?? null;
      if (!imdbId) {
        const show = await fetchExternalJson<TvMazeShow>(
          `https://api.tvmaze.com/shows/${encodeURIComponent(showId)}`
        );
        imdbId = show?.externals?.imdb ?? (show?.name ? await resolveImdbId(show.name, true) : null);
        if (imdbId) {
          await cacheService.setJson(cacheKey, { id: imdbId }, 24 * 3600);
        }
      }
      if (!imdbId) return { sources: [] };
      return { sources: buildImdbMirrors(imdbId, true, safeSeason, safeEpisode) };
    }

    const isSeries = /\/serie\//i.test(urlOrSlug);
    const slug = urlOrSlug
      .replace(/^https?:\/\/[^/]+\/(pelicula|serie|anime)\//i, '')
      .replace(/\/+$/, '');

    const imdbId = await resolveImdbId(slug, isSeries);
    if (!imdbId) return { sources: [] };
    return { sources: buildImdbMirrors(imdbId, isSeries, safeSeason, safeEpisode) };
  },
};
