import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { cacheService } from '../src/services/cache.ts';

describe('cacheService', () => {
  it('stores and retrieves JSON values via memory/Redis fail-open', async () => {
    cacheService.clearMemory();
    const key = `test:cache:${Date.now()}`;
    await cacheService.setJson(key, { ok: true, count: 42 }, 30);
    const val = await cacheService.getJson<{ ok: boolean; count: number }>(key);
    assert.deepEqual(val, { ok: true, count: 42 });
  });

  it('uses getOrSet without calling loader twice when cached', async () => {
    cacheService.clearMemory();
    const key = `test:getOrSet:${Date.now()}`;
    let calls = 0;
    const first = await cacheService.getOrSet(key, 30, async () => {
      calls += 1;
      return { source: 'fresh' };
    });
    const second = await cacheService.getOrSet(key, 30, async () => {
      calls += 1;
      return { source: 'should-not-run' };
    });
    assert.equal(calls, 1);
    assert.deepEqual(first, { source: 'fresh' });
    assert.deepEqual(second, { source: 'fresh' });
  });
});
