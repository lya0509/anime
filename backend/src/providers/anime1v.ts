import type { AnimeSummary, EpisodeStreams, StreamSource } from '../../../packages/shared/src/anime.ts';
import { config } from '../config.ts';
import { buildProxyUrl } from '../services/hlsRewriter.ts';

async function fetchJson<T>(path: string, timeoutMs = 20000): Promise<T> {
  const res = await fetch(`${config.anime1vScraperUrl}${path}`, {
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!res.ok) {
    throw new Error(`anime1v-api error (${res.status}) on ${path}`);
  }
  return (await res.json()) as T;
}

interface SearchResultItem {
  id?: string;
  slug?: string;
  url?: string;
  title?: string;
  image?: string;
  type?: string;
}

interface EpisodeServerItem {
  server?: string;
  url?: string;
}

function serverPriority(name: string, url: string): number {
  const s = `${name} ${url}`.toLowerCase();
  if (s.includes('upnshare') || s.includes('uns.bio')) return 1;
  if (s.includes('streamwish') || s.includes('vidhide') || s.includes('voe')) return 2;
  if (s.includes('streamtape') || s.includes('yourupload')) return 3;
  if (s.includes('zilla-networks')) return 8; // Often refuses connection
  if (s.includes('mp4upload')) return 9; // Often down
  return 5;
}

function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length > 1);
}

function pickBestCandidate(
  items: SearchResultItem[],
  queryTitle: string,
  expectedType?: string
): SearchResultItem | undefined {
  const qNorm = queryTitle.toLowerCase().trim();
  const qTokens = tokenize(queryTitle);
  const wantMovie = (expectedType ?? '').toUpperCase() === 'MOVIE';
  const queryHasSeason = /season|final|part|2nd|3rd|4th|\b[2-9]\b/i.test(qNorm);

  const scored = items.map((item) => {
    const title = (item.title ?? '').toLowerCase().trim();
    const tokens = new Set(tokenize(title));
    const overlap = qTokens.filter((t) => tokens.has(t)).length;
    const overlapRatio = qTokens.length > 0 ? overlap / qTokens.length : 0;

    const isMovie =
      String(item.type ?? '').toLowerCase().includes('movie') ||
      title.includes('movie') ||
      title.includes('pelicula');
    const isLaterSeason = /season\s*[2-9]|final|part\s*[2-9]|[2-9](nd|rd|th)/i.test(title);

    let score = overlapRatio * 100;
    if (title === qNorm) score += 50;
    if (isMovie === wantMovie) score += 20;
    else score -= 30;
    if (!queryHasSeason && isLaterSeason) score -= 25;
    // Prefer shorter/base title when searching for Season 1
    if (!queryHasSeason) score -= Math.max(0, title.length - qNorm.length) * 0.2;

    return { item, score, overlapRatio };
  });

  scored.sort((a, b) => b.score - a.score);
  const best = scored[0];
  // Require strong word overlap (>= 70%) so partial 1-word matches (e.g. "Cafe") never play a wrong anime
  if (!best || best.overlapRatio < 0.7) return undefined;
  return best.item;
}

export const anime1vProvider = {
  async searchSpanish(query: string): Promise<AnimeSummary[]> {
    try {
      const searchData = await fetchJson<{
        data?: { results?: SearchResultItem[] };
        results?: SearchResultItem[];
      }>(`/api/v1/anime/search?q=${encodeURIComponent(query)}&domain=animeav1.com`, 5000);

      const items = searchData.data?.results ?? searchData.results ?? [];
      return items.slice(0, 12).map((item, idx) => ({
        id: `a1v-${encodeURIComponent(item.url || item.slug || String(idx))}`,
        title: item.title ?? query,
        poster: item.image ?? '',
        type: (item.type ?? 'TV').toUpperCase().includes('MOVIE')
          ? 'MOVIE'
          : (item.type ?? 'TV').toUpperCase().includes('OVA')
            ? 'OVA'
            : 'TV',
        episodesSub: null,
        episodesDub: null,
        rating: 'ES',
        provider: 'animeflv',
        lang: 'es',
      }));
    } catch {
      return [];
    }
  },

  async resolveEpisodeByTitle(
    title: string,
    episodeNumber: number,
    episodeId: string,
    expectedType?: string,
    domain = 'animeav1.com'
  ): Promise<EpisodeStreams> {
    const searchData = await fetchJson<{
      data?: { results?: SearchResultItem[] };
      results?: SearchResultItem[];
    }>(`/api/v1/anime/search?q=${encodeURIComponent(title)}&domain=${encodeURIComponent(domain)}`, 12000);

    const items = searchData.data?.results ?? searchData.results ?? [];
    const best = pickBestCandidate(items, title, expectedType);
    if (!best) {
      throw new Error(`No match in anime1v-api for "${title}"`);
    }

    const animeUrl = best.url || best.slug || '';
    if (!animeUrl) {
      throw new Error(`Missing slug/url for "${title}"`);
    }

    const epPageUrl = animeUrl.startsWith('http')
      ? `${animeUrl.replace(/\/+$/, '')}/${episodeNumber}`
      : `https://animeav1.com/media/${animeUrl}/${episodeNumber}`;

    const epData = await fetchJson<{
      data?: {
        servers?: {
          sub?: EpisodeServerItem[];
          dub?: EpisodeServerItem[];
        };
      };
    }>(`/api/v1/anime/episode?url=${encodeURIComponent(epPageUrl)}`);

    const baseProxyUrl = `${config.publicUrl}/api/v1/proxy/hls`;
    const rawSources: Array<StreamSource & { priority: number }> = [];

    const addServers = (list: EpisodeServerItem[] | undefined, prefix: string, langOffset: number) => {
      for (const s of list ?? []) {
        if (!s.url || s.url.toLowerCase().includes('zilla-networks')) continue;
        const isM3U8 = s.url.includes('.m3u8');
        rawSources.push({
          url: isM3U8 ? buildProxyUrl(s.url, baseProxyUrl) : s.url,
          quality: `${prefix} · ${s.server ?? 'Player'}`,
          isM3U8,
          priority: serverPriority(s.server ?? '', s.url) + langOffset,
        });
      }
    };

    addServers(epData.data?.servers?.sub, 'SUB', 0);
    addServers(epData.data?.servers?.dub, 'DUB', 0.5);

    rawSources.sort((a, b) => a.priority - b.priority);

    return {
      episodeId,
      sources: rawSources.map(({ priority: _p, ...rest }) => rest),
      subtitles: [],
    };
  },

  async resolveEmbedUrlsToDirectStream(
    urls: string[]
  ): Promise<{ streamUrl: string; proxiedHlsUrl: string; mediaType: string } | null> {
    const cleanUrls = urls.filter(
      (u): u is string => Boolean(u) && !u.includes('hqq.tv') && !u.includes('netu')
    );
    if (!cleanUrls.length) return null;
    try {
      const resolved = await fetchJson<{
        success?: boolean;
        streamUrl?: string;
        mediaType?: string;
      }>(`/api/v1/anime/resolve?urls=${encodeURIComponent(JSON.stringify(cleanUrls))}`, 20000);

      if (!resolved.success || !resolved.streamUrl) return null;
      const baseProxyUrl = `${config.publicUrl}/api/v1/proxy/hls`;
      return {
        streamUrl: resolved.streamUrl,
        proxiedHlsUrl: buildProxyUrl(resolved.streamUrl, baseProxyUrl),
        mediaType: resolved.mediaType ?? (resolved.streamUrl.includes('.m3u8') ? 'hls' : 'mp4'),
      };
    } catch {
      return null;
    }
  },

  async resolveDirectStreamForRokuAndMp4(
    title: string,
    episodeNumber: number
  ): Promise<{ streamUrl: string; proxiedHlsUrl: string; mediaType: string } | null> {
    // 1. Fast path: TioAnime direct slug
    try {
      const slug = title
        .toLowerCase()
        .replace(/[^a-z0-9\s-]/g, '')
        .trim()
        .replace(/\s+/g, '-');
      const tioUrl = `https://tioanime.com/ver/${slug}-${episodeNumber}`;
      const ep = await fetchJson<{
        data?: { servers?: { sub?: EpisodeServerItem[] } };
      }>(`/api/v1/anime/episode?url=${encodeURIComponent(tioUrl)}`, 8000);

      const tioUrls = (ep.data?.servers?.sub ?? [])
        .map((s) => s.url)
        .filter((u): u is string => Boolean(u));
      const directTio = await this.resolveEmbedUrlsToDirectStream(tioUrls);
      if (directTio) return directTio;
    } catch {
      // Fallback to AnimeAV1 search below
    }

    // 2. Accurate search path: AnimeAV1 search -> extract embed URLs -> resolve direct MP4/HLS
    try {
      const epRes = await this.resolveEpisodeByTitle(
        title,
        episodeNumber,
        `roku-${episodeNumber}`,
        undefined,
        'animeav1.com'
      );
      const av1Urls = epRes.sources.map((s) => s.url).filter(Boolean);
      const directAv1 = await this.resolveEmbedUrlsToDirectStream(av1Urls);
      if (directAv1) return directAv1;
    } catch {
      // ignore
    }

    return null;
  },
};
