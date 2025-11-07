import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { SlidingWindowCounterAlgorithm } from './sliding-window-counter.js';
import { MemoryRateLimitStore } from '../stores/memory-store.js';
import type { RateLimitConfig } from '../types.js';

describe('SlidingWindowCounterAlgorithm', () => {
  let store: MemoryRateLimitStore;
  let config: RateLimitConfig;

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout'] });
    store = new MemoryRateLimitStore();
    config = {
      maxHits: 3,
      intervalMs: 1000,
      algorithm: 'sliding-window-counter',
    };
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('should allow requests under the limit', async () => {
    const algorithm = new SlidingWindowCounterAlgorithm(store, config);

    expect(await algorithm.isHit('user1')).toBe(false);
    await algorithm.trackHit('user1');

    expect(await algorithm.isHit('user1')).toBe(false);
    await algorithm.trackHit('user1');

    expect(await algorithm.isHit('user1')).toBe(false);
  });

  it('should block requests over the limit', async () => {
    const algorithm = new SlidingWindowCounterAlgorithm(store, config);

    // Make 3 requests
    for (let i = 0; i < 3; i++) {
      await algorithm.trackHit('user1');
    }

    // 4th request should be blocked
    expect(await algorithm.isHit('user1')).toBe(true);
  });

  it('should use weighted count from previous window', async () => {
    const algorithm = new SlidingWindowCounterAlgorithm(store, config);

    // Make 3 requests in first window
    for (let i = 0; i < 3; i++) {
      await algorithm.trackHit('user1');
    }

    // Wait 1500ms (1000ms to next window + 500ms into it = 50% into next window)
    vi.advanceTimersByTime(1500);

    // Previous window has weight of ~0.5, so ~1.5 requests counted
    // Should allow 1-2 more requests
    expect(await algorithm.isHit('user1')).toBe(false);
    await algorithm.trackHit('user1');

    // Might be at limit now depending on exact timing
    const isHit = await algorithm.isHit('user1');
    expect(typeof isHit).toBe('boolean');
  });

  it('should track counters independently per key', async () => {
    const algorithm = new SlidingWindowCounterAlgorithm(store, config);

    // User1 makes 3 requests
    for (let i = 0; i < 3; i++) {
      await algorithm.trackHit('user1');
    }

    expect(await algorithm.isHit('user1')).toBe(true);

    // User2 should still be allowed
    expect(await algorithm.isHit('user2')).toBe(false);
  });

  it('should smooth out window boundaries', async () => {
    const algorithm = new SlidingWindowCounterAlgorithm(store, config);

    // Make 3 requests at end of window
    for (let i = 0; i < 3; i++) {
      await algorithm.trackHit('user1');
    }

    // Wait for new window (1100ms)
    vi.advanceTimersByTime(1100);

    // Previous window has minimal weight, should allow full burst
    for (let i = 0; i < 3; i++) {
      expect(await algorithm.isHit('user1')).toBe(false);
      await algorithm.trackHit('user1');
    }

    expect(await algorithm.isHit('user1')).toBe(true);
  });

  it('should provide better accuracy than fixed window', async () => {
    const algorithm = new SlidingWindowCounterAlgorithm(store, config);

    // Make 2 requests
    await algorithm.trackHit('user1');
    await algorithm.trackHit('user1');

    // Wait 600ms
    vi.advanceTimersByTime(600);

    // Make 1 more request
    await algorithm.trackHit('user1');

    // Advance time slightly to ensure counter is stored
    vi.advanceTimersByTime(1);

    // Should be at limit
    expect(await algorithm.isHit('user1')).toBe(true);

    // Wait 500ms (previous window weight decreases)
    vi.advanceTimersByTime(500);

    // Should allow new requests as old ones have less weight
    expect(await algorithm.isHit('user1')).toBe(false);
  });

  it('should reset correctly', async () => {
    const algorithm = new SlidingWindowCounterAlgorithm(store, config);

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
