import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { LeakyBucketAlgorithm } from './leaky-bucket.js';
import { MemoryRateLimitStore } from '../stores/memory-store.js';
import type { RateLimitConfig } from '../types.js';

describe('LeakyBucketAlgorithm', () => {
  let store: MemoryRateLimitStore;
  let config: RateLimitConfig;

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout'] });
    store = new MemoryRateLimitStore();
    config = {
      maxHits: 3,
      intervalMs: 1000,
      algorithm: 'leaky-bucket',
    };
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('should allow requests up to bucket capacity', async () => {
    const algorithm = new LeakyBucketAlgorithm(store, config);

    // Should allow maxHits requests
    for (let i = 0; i < 3; i++) {
      expect(await algorithm.isHit('user1')).toBe(false);
      await algorithm.trackHit('user1');
    }

    // Bucket is full, should block
    expect(await algorithm.isHit('user1')).toBe(true);
  });

  it('should leak requests over time', async () => {
    const algorithm = new LeakyBucketAlgorithm(store, config);

    // Fill the bucket
    for (let i = 0; i < 3; i++) {
      await algorithm.trackHit('user1');
    }

    expect(await algorithm.isHit('user1')).toBe(true);

    // Wait for bucket to leak (1 second = all 3 requests leak)
    vi.advanceTimersByTime(1100);

    // Should allow new requests
    expect(await algorithm.isHit('user1')).toBe(false);
  });

  it('should leak requests gradually', async () => {
    const algorithm = new LeakyBucketAlgorithm(store, config);

    // Fill the bucket
    for (let i = 0; i < 3; i++) {
      await algorithm.trackHit('user1');
    }

    expect(await algorithm.isHit('user1')).toBe(true);

    // Wait for partial leak (333ms = ~1 request leak)
    vi.advanceTimersByTime(333);

    // Should have space for at least 1 request (3 - 1 = 2 tokens remaining)
    expect(await algorithm.isHit('user1')).toBe(false);
    await algorithm.trackHit('user1');

    // Should be full again (2 + 1 = 3 tokens)
    expect(await algorithm.isHit('user1')).toBe(true);
  });

  it('should not allow more than capacity even after long wait', async () => {
    const algorithm = new LeakyBucketAlgorithm(store, config);

    // Make 1 request
    await algorithm.trackHit('user1');

    // Wait for more than interval
    vi.advanceTimersByTime(2000);

    // Bucket should be empty, can add maxHits
    for (let i = 0; i < 3; i++) {
      expect(await algorithm.isHit('user1')).toBe(false);
      await algorithm.trackHit('user1');
    }

    // Should be full
    expect(await algorithm.isHit('user1')).toBe(true);
  });

  it('should track buckets independently per key', async () => {
    const algorithm = new LeakyBucketAlgorithm(store, config);

    // User1 fills bucket
    for (let i = 0; i < 3; i++) {
      await algorithm.trackHit('user1');
    }

    expect(await algorithm.isHit('user1')).toBe(true);

    // User2 should have empty bucket
    expect(await algorithm.isHit('user2')).toBe(false);
  });

  it('should reset correctly', async () => {
    const algorithm = new LeakyBucketAlgorithm(store, config);

    // Fill the bucket
    for (let i = 0; i < 3; i++) {
      await algorithm.trackHit('user1');
    }

    expect(await algorithm.isHit('user1')).toBe(true);

    // Reset
    await algorithm.reset('user1');

    // Should have empty bucket again
    expect(await algorithm.isHit('user1')).toBe(false);
  });

  it('should maintain constant leak rate', async () => {
    const algorithm = new LeakyBucketAlgorithm(store, config);

    // Fill bucket
    for (let i = 0; i < 3; i++) {
      await algorithm.trackHit('user1');
    }

    // Wait 333ms (should leak ~1 request)
    vi.advanceTimersByTime(333);

    expect(await algorithm.isHit('user1')).toBe(false);
    await algorithm.trackHit('user1');

    // Should be full again
    expect(await algorithm.isHit('user1')).toBe(true);
  });
});
