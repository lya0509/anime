import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

const BASE = (process.env.BFF_URL ?? 'http://localhost:4000').replace(/\/+$/, '');

async function fetchJson(path: string, init?: RequestInit) {
  const start = performance.now();
  const res = await fetch(`${BASE}${path}`, {
    headers: { 'Content-Type': 'application/json', ...(init?.headers ?? {}) },
    signal: AbortSignal.timeout(25000),
    ...init,
  });
  const ms = Math.round(performance.now() - start);
  const text = await res.text();
  let json: unknown = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    json = text;
  }
  return { status: res.status, ms, json };
}

describe('Echado BFF — Pruebas de Integración Línea a Línea', () => {
  let sampleAnimeId = '';
  let sampleAnimeTitle = '';
  let sampleEpisodeId = '';
  let sampleStreamUrls: string[] = [];
  let sampleMovieUrl = '';

  it('GET /health responde 200 OK', async () => {
    const res = await fetchJson('/health');
    assert.equal(res.status, 200);
    console.log(`[PASS] /health (${res.ms}ms)`);
  });

  it('GET /api/v1/catalog/trending?lang=es devuelve spotlight y trending', async () => {
    const res = await fetchJson('/api/v1/catalog/trending?lang=es');
    assert.equal(res.status, 200);
    const data = res.json as { spotlight?: Array<{ id: string; title: string }>; trending?: Array<{ id: string; title: string }> };
    assert.ok(Array.isArray(data.trending) && data.trending.length > 0, 'trending debe tener elementos');
    sampleAnimeId = data.trending[0].id;
    sampleAnimeTitle = data.trending[0].title;
    console.log(`[PASS] /catalog/trending (${res.ms}ms) -> ${data.trending.length} animes, muestra: ${sampleAnimeTitle} (${sampleAnimeId})`);
  });

  it('GET /api/v1/catalog/search?q=Naruto&lang=es devuelve resultados', async () => {
    const res = await fetchJson('/api/v1/catalog/search?q=Naruto&lang=es');
    assert.equal(res.status, 200);
    const data = res.json as { results?: unknown[] };
    assert.ok(Array.isArray(data.results) && data.results.length > 0);
    console.log(`[PASS] /catalog/search (${res.ms}ms) -> ${data.results.length} resultados`);
  });

  it('GET /api/v1/catalog/genre/Action?lang=es carga categoría', async () => {
    const res = await fetchJson('/api/v1/catalog/genre/Action?lang=es');
    assert.equal(res.status, 200);
    const data = res.json as { results?: unknown[] };
    assert.ok(Array.isArray(data.results) && data.results.length > 0);
    console.log(`[PASS] /catalog/genre/Action (${res.ms}ms) -> ${data.results.length} resultados`);
  });

  it('GET /api/v1/catalog/schedule?lang=es carga calendario semanal', async () => {
    const res = await fetchJson('/api/v1/catalog/schedule?lang=es');
    assert.equal(res.status, 200);
    const data = res.json as { days?: unknown[] };
    assert.ok(Array.isArray(data.days) && data.days.length > 0);
    console.log(`[PASS] /catalog/schedule (${res.ms}ms) -> ${data.days.length} días`);
  });

  it('GET /api/v1/catalog/random?genres=Action&lang=es devuelve recomendación', async () => {
    const res = await fetchJson('/api/v1/catalog/random?genres=Action&lang=es');
    assert.equal(res.status, 200);
    console.log(`[PASS] /catalog/random (${res.ms}ms)`);
  });

  it('GET /api/v1/catalog/anime/:id/jikan devuelve metadatos MAL (y cachea en Redis)', async () => {
    const first = await fetchJson('/api/v1/catalog/anime/anilist-20/jikan?title=Naruto');
    assert.equal(first.status, 200);
    const data = first.json as { malId?: number; score?: number | null };
    assert.ok(typeof data.malId === 'number' && data.malId > 0, 'malId debe ser positivo');

    const second = await fetchJson('/api/v1/catalog/anime/anilist-20/jikan?title=Naruto');
    assert.equal(second.status, 200);
    console.log(`[PASS] /catalog/anime/:id/jikan (1ra: ${first.ms}ms, 2da cache: ${second.ms}ms) -> MAL #${data.malId}, score: ${data.score}`);
  });

  it('GET /api/v1/catalog/anime/:id/episodes devuelve episodios', async () => {
    const id = sampleAnimeId || 'anilist-20';
    const res = await fetchJson(`/api/v1/catalog/anime/${encodeURIComponent(id)}/episodes?lang=es`);
    assert.equal(res.status, 200);
    const data = res.json as { episodes?: Array<{ id: string }> };
    assert.ok(Array.isArray(data.episodes) && data.episodes.length > 0);
    sampleEpisodeId = data.episodes[0].id;
    console.log(`[PASS] /episodes (${res.ms}ms) -> ${data.episodes.length} eps, ep1: ${sampleEpisodeId}`);
  });

  it('GET /api/v1/catalog/streams resuelve fuentes de video para el episodio', async () => {
    const res = await fetchJson('/api/v1/catalog/streams?episodeId=anilist-20-ep-1&lang=es');
    assert.equal(res.status, 200);
    const data = res.json as { sources?: Array<{ url: string; originalUrl?: string }> };
    assert.ok(Array.isArray(data.sources) && data.sources.length > 0, 'debe resolver al menos 1 fuente');
    sampleStreamUrls = data.sources.map((s) => s.originalUrl || s.url).filter(Boolean);
    console.log(`[PASS] /catalog/streams (${res.ms}ms) -> ${data.sources.length} servidores`);
  });

  it('GET /api/v1/movies/catalog devuelve catálogo de películas y series', async () => {
    const res = await fetchJson('/api/v1/movies/catalog?page=1');
    assert.equal(res.status, 200);
    const data = res.json as { items?: Array<{ url: string; title: string; type?: string }> };
    assert.ok(Array.isArray(data.items) && data.items.length > 0, 'movies catalog debe tener items');
    sampleMovieUrl = data.items[0].url;
    console.log(`[PASS] /movies/catalog (${res.ms}ms) -> ${data.items.length} items, muestra: ${data.items[0].title}`);
  });

  it('GET /api/v1/movies/servers resuelve servidores para una película/serie', async () => {
    assert.ok(sampleMovieUrl, 'sampleMovieUrl requerido');
    const res = await fetchJson(`/api/v1/movies/servers?url=${encodeURIComponent(sampleMovieUrl)}`);
    assert.equal(res.status, 200);
    const data = res.json as { sources?: unknown[] };
    assert.ok(Array.isArray(data.sources) && data.sources.length > 0);
    console.log(`[PASS] /movies/servers (${res.ms}ms) -> ${data.sources.length} servidores`);
  });

  it('GET /api/v1/downloads lista descargas', async () => {
    const res = await fetchJson('/api/v1/downloads');
    assert.equal(res.status, 200);
    console.log(`[PASS] /downloads (${res.ms}ms)`);
  });
});
