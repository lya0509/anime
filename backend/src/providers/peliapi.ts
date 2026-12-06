import { config } from '../config.ts';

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
  async getCatalog(page = 1): Promise<{ items: MovieItem[] }> {
    const data = await fetchJson<{
      data?: RawPeliItem[] | { items?: RawPeliItem[]; results?: RawPeliItem[] };
      items?: RawPeliItem[];
      results?: RawPeliItem[];
    }>(`/api/v1/content/catalog?page=${page}`);
    const list = Array.isArray(data.data)
      ? data.data
      : data.data?.items ?? data.data?.results ?? data.items ?? data.results ?? [];
    return { items: list.map(mapMovie) };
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
    const slug = urlOrSlug
      .replace(/^https?:\/\/[^/]+\/(pelicula|serie|anime)\//i, '')
      .replace(/\/+$/, '');

    const data = await fetchJson<{
      data?: {
        servers?: Array<{
          server?: string;
          name?: string;
          embedUrl?: string;
          url?: string;
          language?: string;
          lang?: string;
        }>;
      };
    }>(`/api/v1/content/info/${encodeURIComponent(slug)}`, 20000);

    const raw = data.data?.servers ?? [];

    return {
      sources: raw
        .filter((s) => Boolean(s.embedUrl || s.url))
        .map((s) => {
          const targetUrl = (s.embedUrl || s.url)!;
          const langLabel = s.language || s.lang;
          return {
            url: targetUrl,
            quality: `${langLabel ? `${langLabel} · ` : ''}${s.server || s.name || 'Player'}`,
            isM3U8: targetUrl.includes('.m3u8'),
          };
        }),
    };
  },
};
