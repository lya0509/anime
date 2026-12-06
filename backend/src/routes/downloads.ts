import type { FastifyInstance } from 'fastify';
import { createReadStream, existsSync } from 'node:fs';
import { basename } from 'node:path';
import { config } from '../config.ts';
import { downloadWorker } from '../services/downloadWorker.ts';

async function resolveDirectMediaUrl(urls: string[]): Promise<string | null> {
  const direct = urls.find((u) => u.includes('.m3u8') || u.endsWith('.mp4'));
  if (direct) return direct;
  try {
    const res = await fetch(
      `${config.anime1vScraperUrl}/api/v1/anime/resolve?urls=${encodeURIComponent(JSON.stringify(urls))}`,
      { signal: AbortSignal.timeout(25000) }
    );
    if (!res.ok) return null;
    const data = (await res.json()) as { success?: boolean; streamUrl?: string };
    return data.success && data.streamUrl ? data.streamUrl : null;
  } catch {
    return null;
  }
}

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
      hlsUrl?: string;
      candidateUrls?: string[];
    };
  }>('/api/v1/downloads', async (req, reply) => {
    const { animeId, episodeId, episodeNumber, title, hlsUrl, candidateUrls = [] } = req.body ?? {};
    const allUrls = [...(hlsUrl ? [hlsUrl] : []), ...candidateUrls].filter(Boolean);
    if (!animeId || !episodeId || allUrls.length === 0) {
      return reply.code(400).send({ error: 'animeId, episodeId and hlsUrl/candidateUrls are required' });
    }

    const resolvedUrl = await resolveDirectMediaUrl(allUrls);
    if (!resolvedUrl) {
      return reply.code(422).send({
        error: 'No se pudo extraer un enlace directo .mp4/.m3u8 desde los servidores de este episodio.',
      });
    }

    const job = await downloadWorker.enqueue({
      animeId,
      episodeId,
      episodeNumber: Number(episodeNumber) || 1,
      title: title || animeId,
      hlsUrl: resolvedUrl,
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
