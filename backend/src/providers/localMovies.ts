import fs from 'node:fs/promises';
import path from 'node:path';

export interface LocalMovieItem {
  id: string;
  title: string;
  filename: string;
  url: string;
  poster: string;
  type: string;
  year: string;
  provider: string;
  sizeBytes: number;
}

const SUPPORTED_EXTS = new Set(['.mp4', '.m4v', '.mov', '.mkv']);

export function getLocalMoviesDir(): string {
  return process.env.LOCAL_MOVIES_DIR || '/app/media/movies';
}

function formatTitleFromFilename(filename: string): { title: string; year: string } {
  const base = path.basename(filename, path.extname(filename));
  const yearMatch = base.match(/(?:^|[\s._(-])((?:19|20)\d{2})(?:$|[\s._)-])/);
  const year = yearMatch ? yearMatch[1] : '';
  const cleaned = base
    .replace(/[\._]+/g, ' ')
    .replace(/\b(1080p|720p|2160p|4k|bluray|webrip|web-dl|x264|x265|hevc|aac|latino|spanish|sub)\b/gi, '')
    .replace(/\((?:19|20)\d{2}\)/g, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
  return { title: cleaned || base, year };
}

export const localMoviesProvider = {
  async listMovies(): Promise<LocalMovieItem[]> {
    const dir = getLocalMoviesDir();
    try {
      await fs.mkdir(dir, { recursive: true });
      const entries = await fs.readdir(dir, { withFileTypes: true });
      const items: LocalMovieItem[] = [];

      for (const entry of entries) {
        if (!entry.isFile()) continue;
        const ext = path.extname(entry.name).toLowerCase();
        if (!SUPPORTED_EXTS.has(ext)) continue;
        const fullPath = path.join(dir, entry.name);
        const stat = await fs.stat(fullPath);
        const { title, year } = formatTitleFromFilename(entry.name);
        items.push({
          id: `local-${encodeURIComponent(entry.name)}`,
          title: `[Local] ${title}`,
          filename: entry.name,
          url: `local://${encodeURIComponent(entry.name)}`,
          poster: 'https://placehold.co/300x450/0f172a/f47521?text=' + encodeURIComponent(title.slice(0, 18)),
          type: 'movie',
          year,
          provider: 'local',
          sizeBytes: stat.size,
        });
      }

      return items.sort((a, b) => a.title.localeCompare(b.title));
    } catch {
      return [];
    }
  },

  resolveSafeFilePath(encodedOrRawName: string): string | null {
    const decoded = decodeURIComponent(encodedOrRawName);
    const safeName = path.basename(decoded);
    if (!safeName || safeName !== decoded) return null;
    const ext = path.extname(safeName).toLowerCase();
    if (!SUPPORTED_EXTS.has(ext)) return null;
    return path.join(getLocalMoviesDir(), safeName);
  },
};
