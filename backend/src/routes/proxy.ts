import type { FastifyInstance } from 'fastify';
import { Readable } from 'node:stream';
import { config } from '../config.ts';
import {
  assertSafeHttpUrl,
  isM3u8Resource,
  rewriteM3u8Playlist,
} from '../services/hlsRewriter.ts';

interface ProxyQuery {
  url?: string;
  ref?: string;
}

export async function registerProxyRoutes(app: FastifyInstance): Promise<void> {
  app.get<{ Querystring: ProxyQuery }>('/api/v1/proxy/hls', async (req, reply) => {
    const { url: rawUrl, ref } = req.query;
    if (!rawUrl) {
      return reply.code(400).send({ error: 'Missing required "url" query parameter' });
    }

    let target: URL;
    try {
      target = assertSafeHttpUrl(rawUrl);
    } catch (err) {
      return reply.code(400).send({ error: (err as Error).message });
    }

    const upstreamHeaders: Record<string, string> = {
      'User-Agent': config.defaultUserAgent,
      Accept: '*/*',
    };

    if (ref) {
      try {
        const refUrl = assertSafeHttpUrl(ref);
        upstreamHeaders.Referer = refUrl.toString();
        upstreamHeaders.Origin = refUrl.origin;
      } catch {
        return reply.code(400).send({ error: 'Invalid "ref" header URL' });
      }
    }

    const rangeHeader = req.headers.range;
    if (typeof rangeHeader === 'string') {
      upstreamHeaders.Range = rangeHeader;
    }

    let upstream: Response;
    try {
      upstream = await fetch(target.toString(), {
        method: 'GET',
        headers: upstreamHeaders,
        redirect: 'follow',
      });
    } catch (err) {
      app.log.error(err, 'Upstream HLS fetch failed');
      return reply.code(502).send({ error: 'Failed to reach upstream media server' });
    }

    reply.header('Access-Control-Allow-Origin', '*');
    reply.header('Access-Control-Expose-Headers', 'Content-Length, Content-Range');

    if (!upstream.ok && upstream.status !== 206) {
      return reply.code(upstream.status).send({
        error: `Upstream responded with status ${upstream.status}`,
      });
    }

    const contentType = upstream.headers.get('content-type');
    const finalUrl = upstream.url || target.toString();

    if (isM3u8Resource(finalUrl, contentType)) {
      const playlistText = await upstream.text();
      const forwardedProto = req.headers['x-forwarded-proto'];
      const proto =
        (Array.isArray(forwardedProto) ? forwardedProto[0] : forwardedProto)?.split(',')[0]?.trim() ||
        req.protocol ||
        'http';
      const host = req.headers.host || 'localhost:4000';
      const baseProxyUrl = `${proto}://${host}/api/v1/proxy/hls`;
      const rewritten = rewriteM3u8Playlist(playlistText, finalUrl, baseProxyUrl, ref);

      reply
        .code(200)
        .header('Content-Type', 'application/vnd.apple.mpegurl; charset=utf-8')
        .header('Cache-Control', 'no-cache');
      return reply.send(rewritten);
    }

    const passthroughHeaders = ['content-type', 'content-length', 'content-range', 'accept-ranges'];
    for (const h of passthroughHeaders) {
      const val = upstream.headers.get(h);
      if (val) reply.header(h, val);
    }
    reply.header('Cache-Control', 'public, max-age=300');
    reply.code(upstream.status);

    if (!upstream.body) {
      return reply.send();
    }

    // Stream chunks directly without buffering into RAM
    const nodeStream = Readable.fromWeb(upstream.body as Parameters<typeof Readable.fromWeb>[0]);
    return reply.send(nodeStream);
  });
}
