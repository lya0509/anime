import type { FastifyInstance } from 'fastify';
import { createReadStream, existsSync } from 'node:fs';
import { basename } from 'node:path';
import { downloadWorker } from '../services/downloadWorker.ts';

export async function registerDownloadRoutes(app: FastifyInstance): Promise<void> {
  app.get('/api/v1/downloads', async () => {
    return { items: downloadWorker.list() };
  });

  app.post<{
    Body: {
      animeId: string;
      episodeId: string;
      episodeNumber: number;
      title: string;
      hlsUrl: string;
    };
  }>('/api/v1/downloads', async (req, reply) => {
    const { animeId, episodeId, episodeNumber, title, hlsUrl } = req.body ?? {};
    if (!animeId || !episodeId || !hlsUrl) {
      return reply.code(400).send({ error: 'animeId, episodeId and hlsUrl are required' });
    }
    const job = await downloadWorker.enqueue({
      animeId,
      episodeId,
      episodeNumber: Number(episodeNumber) || 1,
      title: title || animeId,
      hlsUrl,
    });
    return reply.code(202).send(job);
  });

  app.get<{ Params: { id: string } }>('/api/v1/downloads/:id/file', async (req, reply) => {
    const job = downloadWorker.get(req.params.id);
    if (!job || job.status !== 'completed' || !job.filePath || !existsSync(job.filePath)) {
      return reply.code(404).send({ error: 'Completed download file not found' });
    }
    reply.header('Content-Type', 'video/mp4');
    reply.header('Content-Disposition', `attachment; filename="${basename(job.filePath)}"`);
    return reply.send(createReadStream(job.filePath));
  });

  app.delete<{ Params: { id: string } }>('/api/v1/downloads/:id', async (req, reply) => {
    const removed = await downloadWorker.remove(req.params.id);
    if (!removed) {
      return reply.code(404).send({ error: 'Download job not found' });
    }
    return reply.code(204).send();
  });
}
