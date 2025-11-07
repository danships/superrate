import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { SlidingWindowAlgorithm } from './sliding-window.js';
import { MemoryRateLimitStore } from '../stores/memory-store.js';
import type { RateLimitConfig } from '../types.js';

describe('SlidingWindowAlgorithm', () => {
  let store: MemoryRateLimitStore;
  let config: RateLimitConfig;

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout'] });
    store = new MemoryRateLimitStore();
    config = {
      maxHits: 3,
      intervalMs: 1000,
      algorithm: 'sliding-window',
    };
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('should allow requests under the limit', async () => {
    const algorithm = new SlidingWindowAlgorithm(store, config);

    expect(await algorithm.isHit('user1')).toBe(false);
    await algorithm.trackHit('user1');

    expect(await algorithm.isHit('user1')).toBe(false);
    await algorithm.trackHit('user1');

    expect(await algorithm.isHit('user1')).toBe(false);
  });

  it('should block requests over the limit', async () => {
    const algorithm = new SlidingWindowAlgorithm(store, config);

    // Make 3 requests
    for (let i = 0; i < 3; i++) {
      await algorithm.trackHit('user1');
    }

    // 4th request should be blocked
    expect(await algorithm.isHit('user1')).toBe(true);
  });

  it('should allow requests after window expires', async () => {
    const algorithm = new SlidingWindowAlgorithm(store, config);

    // Make 3 requests
    for (let i = 0; i < 3; i++) {
      await algorithm.trackHit('user1');
    }

    expect(await algorithm.isHit('user1')).toBe(true);

    // Wait for window to expire
    vi.advanceTimersByTime(1100);

    // Should allow new requests
    expect(await algorithm.isHit('user1')).toBe(false);
  });

  it('should track hits independently per key', async () => {
    const algorithm = new SlidingWindowAlgorithm(store, config);

    // User1 makes 3 requests
    for (let i = 0; i < 3; i++) {
      await algorithm.trackHit('user1');
    }

    // User1 is blocked
    expect(await algorithm.isHit('user1')).toBe(true);

    // User2 should still be allowed
    expect(await algorithm.isHit('user2')).toBe(false);
  });

  it('should handle sliding window correctly', async () => {
    const algorithm = new SlidingWindowAlgorithm(store, config);

    // Make 2 requests
    await algorithm.trackHit('user1');
    await algorithm.trackHit('user1');

    // Wait 600ms
    vi.advanceTimersByTime(600);

    // Make 1 more request (total 3)
    await algorithm.trackHit('user1');

    // Should be at limit
    expect(await algorithm.isHit('user1')).toBe(true);

    // Wait another 500ms (first 2 requests should expire)
    vi.advanceTimersByTime(500);

    // Should allow new requests (only 1 request in current window)
    expect(await algorithm.isHit('user1')).toBe(false);
  });

  it('should reset correctly', async () => {
    const algorithm = new SlidingWindowAlgorithm(store, config);

    // Make 3 requests
    for (let i = 0; i < 3; i++) {
      await algorithm.trackHit('user1');
    }

    expect(await algorithm.isHit('user1')).toBe(true);

    // Reset
    await algorithm.reset('user1');

    // Should allow new requests
    expect(await algorithm.isHit('user1')).toBe(false);
  });
});
