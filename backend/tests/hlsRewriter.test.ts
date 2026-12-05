import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  assertSafeHttpUrl,
  buildProxyUrl,
  isM3u8Resource,
  rewriteM3u8Playlist,
} from '../src/services/hlsRewriter.ts';

describe('hlsRewriter — Anti-SSRF', () => {
  it('allows public HTTPS and HTTP URLs', () => {
    const parsed = assertSafeHttpUrl('https://cdn.example.com/master.m3u8');
    assert.equal(parsed.hostname, 'cdn.example.com');
  });

  it('blocks localhost, loopback, private RFC1918 and non-HTTP protocols', () => {
    const blocked = [
      'http://localhost:3001/health',
      'http://127.0.0.1:4000/api',
      'http://10.0.0.5/internal.m3u8',
      'http://192.168.1.10/video.ts',
      'http://172.16.0.2/secret',
      'http://169.254.169.254/latest/meta-data/',
      'file:///etc/passwd',
      'ftp://cdn.example.com/file.ts',
    ];
    for (const url of blocked) {
      assert.throws(() => assertSafeHttpUrl(url), `Expected SSRF block for ${url}`);
    }
  });
});

describe('hlsRewriter — Playlist rewriting', () => {
  const baseProxy = 'http://localhost:4000/api/v1/proxy/hls';
  const referer = 'https://megacloud.tv/';
  const sourceUrl = 'https://cdn.example.com/hls/ep1/index.m3u8';

  it('rewrites relative segments, absolute URLs, AES-128 keys and subtitles', () => {
    const input = [
      '#EXTM3U',
      '#EXT-X-VERSION:3',
      '#EXT-X-KEY:METHOD=AES-128,URI="keys/enc.key"',
      '#EXT-X-MEDIA:TYPE=SUBTITLES,GROUP-ID="subs",NAME="English",URI="../subs/en.vtt"',
      '#EXTINF:6.000,',
      'seg_001.ts',
      '#EXTINF:6.000,',
      'https://other-cdn.example.com/seg_002.ts',
    ].join('\n');

    const output = rewriteM3u8Playlist(input, sourceUrl, baseProxy, referer);

    const expectedKey = buildProxyUrl('https://cdn.example.com/hls/ep1/keys/enc.key', baseProxy, referer);
    const expectedSub = buildProxyUrl('https://cdn.example.com/hls/subs/en.vtt', baseProxy, referer);
    const expectedSeg1 = buildProxyUrl('https://cdn.example.com/hls/ep1/seg_001.ts', baseProxy, referer);
    const expectedSeg2 = buildProxyUrl('https://other-cdn.example.com/seg_002.ts', baseProxy, referer);

    assert.ok(output.includes(`URI="${expectedKey}"`), 'AES-128 key URI should be proxied');
    assert.ok(output.includes(`URI="${expectedSub}"`), 'Subtitle URI should be proxied');
    assert.ok(output.includes(expectedSeg1), 'Relative segment should be resolved and proxied');
    assert.ok(output.includes(expectedSeg2), 'Absolute segment should be proxied');
  });

  it('detects m3u8 by content-type or file extension', () => {
    assert.equal(isM3u8Resource('https://cdn.example.com/stream', 'application/vnd.apple.mpegurl'), true);
    assert.equal(isM3u8Resource('https://cdn.example.com/master.m3u8', 'text/plain'), true);
    assert.equal(isM3u8Resource('https://cdn.example.com/seg1.ts', 'video/mp2t'), false);
  });
});
