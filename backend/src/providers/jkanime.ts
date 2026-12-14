import type { EpisodeStreams, StreamSource } from '../../../packages/shared/src/anime.ts';
import { config } from '../config.ts';

interface JkSearchItem {
  slug: string;
  title: string;
  poster?: string;
}

interface JkServerItem {
  name: string;
  url: string;
  type?: string;
}

async function fetchJkJson<T>(path: string): Promise<T | null> {
  try {
    const res = await fetch(`${config.jkanimeScraperUrl}${path}`, {
      signal: AbortSignal.timeout(10000),
    });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  }
}

export const jkanimeProvider = {
  async resolveEpisodeByTitle(
    title: string,
    episodeNumber: number,
    episodeId: string
  ): Promise<EpisodeStreams | null> {
    const search = await fetchJkJson<{ results?: JkSearchItem[] }>(
      `/api/v1/search?q=${encodeURIComponent(title)}`
    );
    const qTokens = title
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, ' ')
      .split(/\s+/)
      .filter((w) => w.length > 2);
    const match = (search?.results ?? []).find((item) => {
      const t = item.title.toLowerCase();
      if (qTokens.length === 0) return t.includes(title.toLowerCase());
      const hits = qTokens.filter((w) => t.includes(w)).length;
      return hits / qTokens.length >= 0.6;
    });
    if (!match?.slug) return null;

    const serversRes = await fetchJkJson<{ servers?: JkServerItem[] }>(
      `/api/v1/servers?slug=${encodeURIComponent(match.slug)}&ep=${episodeNumber}`
    );
    const servers = serversRes?.servers ?? [];
    if (servers.length === 0) return null;

    const sources: StreamSource[] = servers.map((srv) => {
      const isHls = srv.url.includes('.m3u8');
      return {
        url: isHls
          ? `${config.publicUrl}/api/v1/proxy/hls?url=${encodeURIComponent(srv.url)}`
          : srv.url,
        originalUrl: srv.url,
        quality: srv.name || 'JKAnime',
        isM3U8: isHls,
        isEmbed: !isHls && !srv.url.endsWith('.mp4'),
      };
    });

    return {
      episodeId,
      provider: 'animeflv',
      sources,
      subtitles: [],
    };
  },
};
