import type { FastifyInstance } from 'fastify';
import type { WatchProgress } from '../../../packages/shared/src/anime.ts';

interface WatchlistItem {
  animeId: string;
  provider: 'hianime' | 'animeflv';
  title: string;
  poster: string;
  addedAt: string;
}

const progressStore = new Map<string, WatchProgress>();
const watchlistStore = new Map<string, WatchlistItem>();

export async function registerUserRoutes(app: FastifyInstance): Promise<void> {
  app.get('/api/v1/user/progress', async () => {
    const items = Array.from(progressStore.values()).sort((a, b) =>
      b.updatedAt.localeCompare(a.updatedAt)
    );
    return { items };
  });

  app.put<{
    Body: {
      animeId: string;
      episodeId: string;
      episodeNumber: number;
      positionSeconds: number;
      durationSeconds: number;
    };
  }>('/api/v1/user/progress', async (req, reply) => {
    const { animeId, episodeId, episodeNumber, positionSeconds, durationSeconds } = req.body ?? {};
    if (!animeId || !episodeId) {
      return reply.code(400).send({ error: 'animeId and episodeId are required' });
    }
    const record: WatchProgress = {
      animeId,
      episodeId,
      episodeNumber: Number(episodeNumber) || 1,
      positionSeconds: Math.max(0, Number(positionSeconds) || 0),
      durationSeconds: Math.max(0, Number(durationSeconds) || 0),
      updatedAt: new Date().toISOString(),
    };
    progressStore.set(`${animeId}:${episodeId}`, record);
    return record;
  });

  app.get('/api/v1/user/watchlist', async () => {
    return { items: Array.from(watchlistStore.values()) };
  });

  app.post<{
    Body: { animeId: string; provider?: 'hianime' | 'animeflv'; title: string; poster: string };
  }>('/api/v1/user/watchlist', async (req, reply) => {
    const { animeId, provider = 'hianime', title, poster } = req.body ?? {};
    if (!animeId || !title) {
      return reply.code(400).send({ error: 'animeId and title are required' });
    }
    const item: WatchlistItem = {
      animeId,
      provider,
      title,
      poster: poster ?? '',
      addedAt: new Date().toISOString(),
    };
    watchlistStore.set(`${provider}:${animeId}`, item);
    return reply.code(201).send(item);
  });

  app.delete<{ Params: { animeId: string }; Querystring: { provider?: string } }>(
    '/api/v1/user/watchlist/:animeId',
    async (req, reply) => {
      const provider = req.query.provider ?? 'hianime';
      watchlistStore.delete(`${provider}:${req.params.animeId}`);
      return reply.code(204).send();
    }
  );
}
