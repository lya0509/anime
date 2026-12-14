import type { FastifyInstance } from 'fastify';
import { releaseTracker } from '../services/releaseTracker.ts';

export async function registerNotificationRoutes(app: FastifyInstance): Promise<void> {
  app.get('/api/v1/notifications', async () => {
    return releaseTracker.listNotifications();
  });

  app.post<{ Body: { animeId?: string; title?: string; lastKnownEpisode?: number } }>(
    '/api/v1/notifications/track',
    async (req, reply) => {
      const { animeId, title, lastKnownEpisode = 0 } = req.body ?? {};
      if (!animeId || !title) {
        return reply.code(400).send({ error: 'animeId and title are required' });
      }
      const tracked = releaseTracker.track(animeId, title, Number(lastKnownEpisode) || 0);
      return reply.code(201).send(tracked);
    }
  );

  app.delete<{ Params: { animeId: string } }>(
    '/api/v1/notifications/track/:animeId',
    async (req, reply) => {
      const removed = releaseTracker.untrack(req.params.animeId);
      if (!removed) {
        return reply.code(404).send({ error: 'Tracked anime not found' });
      }
      return reply.code(204).send();
    }
  );

  app.post('/api/v1/notifications/check', async () => {
    return releaseTracker.checkNow();
  });

  app.post('/api/v1/notifications/read-all', async () => {
    releaseTracker.markAllRead();
    return { ok: true };
  });
}
