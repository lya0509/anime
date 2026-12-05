const PRIVATE_HOST_PATTERNS: RegExp[] = [
  /^localhost$/i,
  /^127\./,
  /^10\./,
  /^192\.168\./,
  /^169\.254\./,
  /^172\.(1[6-9]|2\d|3[01])\./,
  /^0\.0\.0\.0$/,
  /^\[?::1\]?$/,
  /^\[?fc[0-9a-f]{2}:/i,
  /^\[?fd[0-9a-f]{2}:/i,
  /^\[?fe80:/i,
  /\.local$/i,
  /\.internal$/i,
];

export function assertSafeHttpUrl(rawUrl: string): URL {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new Error('Invalid target URL');
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error(`Unsupported URL protocol: ${parsed.protocol}`);
  }

  const hostname = parsed.hostname.toLowerCase();
  for (const pattern of PRIVATE_HOST_PATTERNS) {
    if (pattern.test(hostname)) {
      throw new Error(`Blocked private or internal host: ${hostname}`);
    }
  }

  return parsed;
}

export function buildProxyUrl(
  targetUrl: string,
  baseProxyUrl: string,
  referer?: string
): string {
  const params = new URLSearchParams({ url: targetUrl });
  if (referer) {
    params.set('ref', referer);
  }
  return `${baseProxyUrl}?${params.toString()}`;
}

export function isM3u8Resource(targetUrl: string, contentType?: string | null): boolean {
  const ct = (contentType ?? '').toLowerCase();
  if (
    ct.includes('application/vnd.apple.mpegurl') ||
    ct.includes('application/x-mpegurl') ||
    ct.includes('audio/mpegurl')
  ) {
    return true;
  }
  try {
    const pathname = new URL(targetUrl).pathname.toLowerCase();
    return pathname.endsWith('.m3u8');
  } catch {
    return false;
  }
}

export function rewriteM3u8Playlist(
  playlistText: string,
  sourceUrl: string,
  baseProxyUrl: string,
  referer?: string
): string {
  const lines = playlistText.split(/\r?\n/);

  return lines
    .map((line) => {
      const trimmed = line.trim();
      if (!trimmed) return line;

      if (trimmed.startsWith('#')) {
        return line.replace(/URI="([^"]+)"/g, (_match, rawUri: string) => {
          const resolved = new URL(rawUri, sourceUrl).toString();
          return `URI="${buildProxyUrl(resolved, baseProxyUrl, referer)}"`;
        });
      }

      const resolved = new URL(trimmed, sourceUrl).toString();
      return buildProxyUrl(resolved, baseProxyUrl, referer);
    })
    .join('\n');
}
