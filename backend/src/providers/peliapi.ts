import { config } from '../config.ts';
import { cacheService } from '../services/cache.ts';

async function resolveImdbId(slug: string, isSeries: boolean): Promise<string | null> {
  const cleanQuery = slug.replace(/-/g, ' ').trim();
  if (!cleanQuery) return null;
  const cacheKey = `imdb:${isSeries ? 'tv' : 'movie'}:${cleanQuery.toLowerCase()}`;
  const cached = await cacheService.getJson<{ id: string }>(cacheKey);
  if (cached?.id) return cached.id;

  try {
    const res = await fetch(
      `https://v3.sg.media-imdb.com/suggestion/x/${encodeURIComponent(cleanQuery)}.json`,
      { signal: AbortSignal.timeout(8000) }
    );
    if (!res.ok) return null;
    const data = (await res.json()) as {
      d?: Array<{ id?: string; qid?: string }>;
    };
    const items = (data.d ?? []).filter((x) => x.id?.startsWith('tt'));
    const preferred = isSeries
      ? items.find((x) => x.qid === 'tvSeries' || x.qid === 'tvMiniSeries') ?? items[0]
      : items.find((x) => x.qid === 'movie') ?? items[0];
    if (!preferred?.id) return null;
    await cacheService.setJson(cacheKey, { id: preferred.id }, 24 * 3600);
    return preferred.id;
  } catch {
    return null;
  }
}

async function fetchJson<T>(path: string, timeoutMs = 15000): Promise<T> {
  const res = await fetch(`${config.peliApiUrl}${path}`, {
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!res.ok) {
    throw new Error(`peli-api error (${res.status}) on ${path}`);
  }
  return (await res.json()) as T;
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

export const peliApiProvider = {
  async getCatalog(page = 1, type?: string, genre?: string): Promise<{ items: MovieItem[] }> {
    const params = new URLSearchParams({ page: String(page) });
    if (type && (type === 'movie' || type === 'series')) params.set('type', type);
    if (genre && genre.trim()) params.set('genre', genre.trim().toLowerCase());
    const cacheKey = `movies:catalog:${params.toString()}`;
    const cached = await cacheService.getJson<{ items: MovieItem[] }>(cacheKey);
    if (cached && cached.items.length > 0) return cached;

    const data = await fetchJson<{
      data?: RawPeliItem[] | { items?: RawPeliItem[]; results?: RawPeliItem[] };
      items?: RawPeliItem[];
      results?: RawPeliItem[];
    }>(`/api/v1/content/catalog?${params.toString()}`, 25000);
    const list = Array.isArray(data.data)
      ? data.data
      : data.data?.items ?? data.data?.results ?? data.items ?? data.results ?? [];
    const result = { items: list.map(mapMovie) };
    if (result.items.length > 0) {
      await cacheService.setJson(cacheKey, result, 300);
    }
    return result;
  },

  async search(q: string): Promise<{ results: MovieItem[] }> {
    const data = await fetchJson<{
      data?: RawPeliItem[] | { items?: RawPeliItem[]; results?: RawPeliItem[] };
      items?: RawPeliItem[];
      results?: RawPeliItem[];
    }>(`/api/v1/content/search?q=${encodeURIComponent(q)}`);
    const list = Array.isArray(data.data)
      ? data.data
      : data.data?.items ?? data.data?.results ?? data.items ?? data.results ?? [];
    return { results: list.map(mapMovie) };
  },

  async getServers(urlOrSlug: string): Promise<{ sources: Array<{ url: string; quality: string; isM3U8: boolean }> }> {
    const isSeries = /\/serie\//i.test(urlOrSlug);
    const slug = urlOrSlug
      .replace(/^https?:\/\/[^/]+\/(pelicula|serie|anime)\//i, '')
      .replace(/\/+$/, '');

    type RawServer = {
      server?: string;
      name?: string;
      embedUrl?: string;
      url?: string;
      language?: string;
      lang?: string;
    };

    let raw: RawServer[] = [];

    if (isSeries) {
      const data = await fetchJson<{
        data?: { servers?: RawServer[] } | RawServer[];
        servers?: RawServer[];
      }>(`/api/v1/content/servers?slug=${encodeURIComponent(slug)}&season=1&episode=1`, 20000);
      raw = Array.isArray(data.data)
        ? data.data
        : data.data?.servers ?? data.servers ?? [];
    } else {
      const data = await fetchJson<{
        data?: { servers?: RawServer[] };
      }>(`/api/v1/content/info/${encodeURIComponent(slug)}`, 20000);
      raw = data.data?.servers ?? [];
    }

    const mapped = raw
      .filter((s) => Boolean(s.embedUrl || s.url))
      .map((s) => {
        const targetUrl = (s.embedUrl || s.url)!;
        const langLabel = s.language || s.lang;
        return {
          url: targetUrl,
          quality: `${langLabel ? `${langLabel} · ` : ''}${s.server || s.name || 'Player'}`,
          isM3U8: targetUrl.includes('.m3u8'),
        };
      });

    if (mapped.length > 0) {
      return { sources: mapped };
    }

    // Fallback via IMDb ID -> VidSrc / SuperEmbed when peli-api returns empty servers
    const imdbId = await resolveImdbId(slug, isSeries);
    if (!imdbId) return { sources: [] };

    if (isSeries) {
      return {
        sources: [
          { url: `https://vidsrc.xyz/embed/tv/${imdbId}/1/1`, quality: 'VidSrc · T1 E1', isM3U8: false },
          { url: `https://vidsrc.to/embed/tv/${imdbId}/1/1`, quality: 'VidSrc.to · T1 E1', isM3U8: false },
          { url: `https://multiembed.mov/?video_id=${imdbId}&s=1&e=1`, quality: 'SuperEmbed · T1 E1', isM3U8: false },
        ],
      };
    }

    return {
      sources: [
        { url: `https://vidsrc.xyz/embed/movie/${imdbId}`, quality: 'VidSrc · HD', isM3U8: false },
        { url: `https://vidsrc.to/embed/movie/${imdbId}`, quality: 'VidSrc.to · HD', isM3U8: false },
        { url: `https://multiembed.mov/?video_id=${imdbId}`, quality: 'SuperEmbed · HD', isM3U8: false },
      ],
    };
  },
};
