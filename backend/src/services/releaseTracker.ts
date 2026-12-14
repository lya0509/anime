import { anilistProvider } from '../providers/anilist.ts';

export interface TrackedAnime {
  animeId: string;
  title: string;
  lastKnownEpisode: number;
  addedAt: string;
}

export interface ReleaseNotification {
  id: string;
  animeId: string;
  title: string;
  episode: number;
  message: string;
  createdAt: string;
  read: boolean;
}

const trackedMap = new Map<string, TrackedAnime>();
const notifications: ReleaseNotification[] = [];
let pollTimer: NodeJS.Timeout | null = null;

function pushNotification(animeId: string, title: string, episode: number, message: string): void {
  const dedupeId = `${animeId}-ep-${episode}`;
  if (notifications.some((n) => n.id === dedupeId)) return;
  notifications.unshift({
    id: dedupeId,
    animeId,
    title,
    episode,
    message,
    createdAt: new Date().toISOString(),
    read: false,
  });
  if (notifications.length > 100) {
    notifications.length = 100;
  }
}

export const releaseTracker = {
  track(animeId: string, title: string, lastKnownEpisode = 0): TrackedAnime {
    const entry: TrackedAnime = {
      animeId,
      title,
      lastKnownEpisode: Math.max(0, lastKnownEpisode),
      addedAt: new Date().toISOString(),
    };
    trackedMap.set(animeId, entry);
    return entry;
  },

  untrack(animeId: string): boolean {
    return trackedMap.delete(animeId);
  },

  listTracked(): TrackedAnime[] {
    return Array.from(trackedMap.values());
  },

  listNotifications(): { unreadCount: number; items: ReleaseNotification[]; tracked: TrackedAnime[] } {
    return {
      unreadCount: notifications.filter((n) => !n.read).length,
      items: notifications,
      tracked: this.listTracked(),
    };
  },

  markAllRead(): void {
    for (const n of notifications) {
      n.read = true;
    }
  },

  async checkNow(): Promise<{ checked: number; newNotifications: number }> {
    let newCount = 0;
    const items = this.listTracked();

    for (const item of items) {
      if (!item.animeId.startsWith('anilist-')) continue;
      const numericId = Number(item.animeId.replace('anilist-', ''));
      if (!numericId) continue;

      try {
        const detail = await anilistProvider.getDetail(numericId, 'es');
        const currentAired = detail.nextAiringEpisode
          ? Math.max(0, detail.nextAiringEpisode.episode - 1)
          : detail.totalEpisodes || 0;

        if (currentAired > item.lastKnownEpisode) {
          pushNotification(
            item.animeId,
            item.title || detail.title,
            currentAired,
            `¡Nuevo episodio ${currentAired} disponible de ${item.title || detail.title}!`
          );
          item.lastKnownEpisode = currentAired;
          newCount += 1;
        }
      } catch {
        // Ignore transient provider errors during background polling
      }
    }

    return { checked: items.length, newNotifications: newCount };
  },

  startPolling(intervalMs = 30 * 60 * 1000): void {
    if (pollTimer) return;
    pollTimer = setInterval(() => {
      void this.checkNow();
    }, intervalMs);
    pollTimer.unref();
  },
};
