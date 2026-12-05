export type ProviderLang = 'en' | 'es';
export type ProviderId = 'hianime' | 'animeflv';

export interface AnimeSummary {
  id: string;
  title: string;
  poster: string;
  type: string;
  episodesSub?: number | null;
  episodesDub?: number | null;
  rating?: string | null;
  provider: ProviderId;
  lang: ProviderLang;
}

export interface AnimeDetail extends AnimeSummary {
  synopsis: string;
  genres: string[];
  status: string;
  year?: number | null;
  totalEpisodes?: number | null;
  anilistId?: number | null;
  tmdbId?: number | null;
}

export interface Episode {
  id: string;
  number: number;
  title: string;
  isFiller?: boolean;
  thumbnail?: string | null;
}

export interface StreamSource {
  url: string;
  quality: string;
  isM3U8: boolean;
  headers?: Record<string, string>;
}

export interface SubtitleTrack {
  url: string;
  lang: string;
  label: string;
}

export interface EpisodeStreams {
  episodeId: string;
  sources: StreamSource[];
  subtitles: SubtitleTrack[];
  intro?: { start: number; end: number };
  outro?: { start: number; end: number };
}

export interface WatchProgress {
  animeId: string;
  episodeId: string;
  episodeNumber: number;
  positionSeconds: number;
  durationSeconds: number;
  updatedAt: string;
}

export type DownloadStatus = 'queued' | 'downloading' | 'completed' | 'failed';

export interface DownloadJob {
  id: string;
  animeId: string;
  episodeId: string;
  episodeNumber: number;
  title: string;
  status: DownloadStatus;
  progressPercent: number;
  filePath?: string | null;
  error?: string | null;
  createdAt: string;
}
