import { spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { mkdir, unlink } from 'node:fs/promises';
import { join } from 'node:path';
import type { DownloadJob } from '../../../packages/shared/src/anime.ts';

const DOWNLOADS_DIR = process.env.DOWNLOADS_DIR ?? '/tmp/echado-downloads';
const FFMPEG_PATH = process.env.FFMPEG_PATH ?? 'ffmpeg';

const jobs = new Map<string, DownloadJob>();

function sanitizeFilename(input: string): string {
  return input.replace(/[^a-zA-Z0-9._-]+/g, '_').slice(0, 100);
}

export const downloadWorker = {
  list(): DownloadJob[] {
    return Array.from(jobs.values()).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  },

  get(id: string): DownloadJob | undefined {
    return jobs.get(id);
  },

  async enqueue(params: {
    animeId: string;
    episodeId: string;
    episodeNumber: number;
    title: string;
    hlsUrl: string;
  }): Promise<DownloadJob> {
    await mkdir(DOWNLOADS_DIR, { recursive: true });
    const id = randomUUID();
    const safeName = `${sanitizeFilename(params.title)}_ep${params.episodeNumber}_${id.slice(0, 8)}.mp4`;
    const outputPath = join(DOWNLOADS_DIR, safeName);

    const job: DownloadJob = {
      id,
      animeId: params.animeId,
      episodeId: params.episodeId,
      episodeNumber: params.episodeNumber,
      title: params.title,
      status: 'queued',
      progressPercent: 0,
      filePath: outputPath,
      error: null,
      createdAt: new Date().toISOString(),
    };
    jobs.set(id, job);

    // Run FFmpeg remux (HLS -> MP4 without re-encoding) asynchronously
    queueMicrotask(() => {
      job.status = 'downloading';
      const proc = spawn(FFMPEG_PATH, [
        '-y',
        '-i',
        params.hlsUrl,
        '-c',
        'copy',
        '-bsf:a',
        'aac_adtstoasc',
        outputPath,
      ]);

      let stderrTail = '';
      proc.stderr.on('data', (chunk: Buffer) => {
        stderrTail = (stderrTail + chunk.toString()).slice(-1000);
        if (job.progressPercent < 90) {
          job.progressPercent = Math.min(90, job.progressPercent + 5);
        }
      });

      proc.on('error', (err) => {
        job.status = 'failed';
        job.error = err.message;
      });

      proc.on('close', (code) => {
        if (code === 0) {
          job.status = 'completed';
          job.progressPercent = 100;
        } else {
          job.status = 'failed';
          job.error = `ffmpeg exited with code ${code}: ${stderrTail.slice(-200)}`;
        }
      });
    });

    return job;
  },

  async remove(id: string): Promise<boolean> {
    const job = jobs.get(id);
    if (!job) return false;
    if (job.filePath) {
      await unlink(job.filePath).catch(() => {});
    }
    jobs.delete(id);
    return true;
  },
};
