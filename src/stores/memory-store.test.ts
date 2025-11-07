import { describe, it, expect, beforeEach } from 'vitest';
import { MemoryRateLimitStore } from './memory-store.js';

describe('MemoryRateLimitStore', () => {
  let store: MemoryRateLimitStore;

  beforeEach(() => {
    store = new MemoryRateLimitStore();
  });

  it('should return 0 hits for new key', async () => {
    const hits = await store.getHits('user1', Date.now() - 1000);
    expect(hits).toBe(0);
  });

  it('should record and retrieve hits', async () => {
    const now = Date.now();
    await store.recordHit('user1', now);
    await store.recordHit('user1', now + 100);

    const hits = await store.getHits('user1', now - 1000);
    expect(hits).toBe(2);
  });

  it('should filter out old hits', async () => {
    const now = Date.now();
    await store.recordHit('user1', now - 2000);
    await store.recordHit('user1', now - 500);
    await store.recordHit('user1', now);

    const hits = await store.getHits('user1', now - 1000);
    expect(hits).toBe(2);
  });

  it('should reset hits for a key', async () => {
    const now = Date.now();
    await store.recordHit('user1', now);
    await store.recordHit('user1', now + 100);

    await store.reset('user1');
    const hits = await store.getHits('user1', now - 1000);
    expect(hits).toBe(0);
  });

  it('should cleanup old entries', async () => {
    const now = Date.now();
    await store.recordHit('user1', now - 2000);
    await store.recordHit('user2', now);

    await store.cleanup(now - 1000);

    expect(await store.getHits('user1', now - 3000)).toBe(0);
    expect(await store.getHits('user2', now - 1000)).toBe(1);
  });
});
