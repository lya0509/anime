import * as FileSystem from 'expo-file-system';
import AsyncStorage from '@react-native-async-storage/async-storage';

export interface OfflineEpisode {
  id: string;
  animeId: string;
  title: string;
  episodeNumber: number;
  localUri: string;
  downloadedAt: string;
}

const OFFLINE_DIR = `${FileSystem.documentDirectory}offline/`;
const INDEX_KEY = 'echado_offline_episodes_v1';

async function readIndex(): Promise<OfflineEpisode[]> {
  const raw = await AsyncStorage.getItem(INDEX_KEY);
  return raw ? (JSON.parse(raw) as OfflineEpisode[]) : [];
}

async function writeIndex(items: OfflineEpisode[]): Promise<void> {
  await AsyncStorage.setItem(INDEX_KEY, JSON.stringify(items));
}

export const offlineManager = {
  async list(): Promise<OfflineEpisode[]> {
    return readIndex();
  },

  async downloadEpisode(
    params: {
      id: string;
      animeId: string;
      title: string;
      episodeNumber: number;
      remoteMp4Url: string;
    },
    onProgress?: (percent: number) => void
  ): Promise<OfflineEpisode> {
    await FileSystem.makeDirectoryAsync(OFFLINE_DIR, { intermediates: true });
    const localUri = `${OFFLINE_DIR}${params.id}.mp4`;

    const resumable = FileSystem.createDownloadResumable(
      params.remoteMp4Url,
      localUri,
      {},
      (progress) => {
        if (progress.totalBytesExpectedToWrite > 0 && onProgress) {
          const pct = Math.round(
            (progress.totalBytesWritten / progress.totalBytesExpectedToWrite) * 100
          );
          onProgress(pct);
        }
      }
    );

    const result = await resumable.downloadAsync();
    if (!result?.uri) {
      throw new Error('Offline download failed');
    }

    const entry: OfflineEpisode = {
      id: params.id,
      animeId: params.animeId,
      title: params.title,
      episodeNumber: params.episodeNumber,
      localUri: result.uri,
      downloadedAt: new Date().toISOString(),
    };

    const existing = await readIndex();
    const updated = [entry, ...existing.filter((e) => e.id !== entry.id)];
    await writeIndex(updated);
    return entry;
  },

  async remove(id: string): Promise<void> {
    const existing = await readIndex();
    const target = existing.find((e) => e.id === id);
    if (target) {
      await FileSystem.deleteAsync(target.localUri, { idempotent: true });
    }
    await writeIndex(existing.filter((e) => e.id !== id));
  },
};
