import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { FixedWindowAlgorithm } from './fixed-window.js';
import { MemoryRateLimitStore } from '../stores/memory-store.js';
import type { RateLimitConfig } from '../types.js';

describe('FixedWindowAlgorithm', () => {
  let store: MemoryRateLimitStore;
  let config: RateLimitConfig;

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout'] });
    store = new MemoryRateLimitStore();
    config = {
      maxHits: 3,
      intervalMs: 1000,
      algorithm: 'fixed-window',
    };
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('should allow requests under the limit', async () => {
    const algorithm = new FixedWindowAlgorithm(store, config);

    expect(await algorithm.isHit('user1')).toBe(false);
    await algorithm.trackHit('user1');

    expect(await algorithm.isHit('user1')).toBe(false);
    await algorithm.trackHit('user1');

    expect(await algorithm.isHit('user1')).toBe(false);
  });

  it('should block requests over the limit', async () => {
    const algorithm = new FixedWindowAlgorithm(store, config);

    // Make 3 requests
    for (let i = 0; i < 3; i++) {
      await algorithm.trackHit('user1');
    }

    // 4th request should be blocked
    expect(await algorithm.isHit('user1')).toBe(true);
  });

  it('should reset counter at window boundary', async () => {
    const algorithm = new FixedWindowAlgorithm(store, config);

    // Make 3 requests
    for (let i = 0; i < 3; i++) {
      await algorithm.trackHit('user1');
    }

    expect(await algorithm.isHit('user1')).toBe(true);

    // Wait for window to expire
    vi.advanceTimersByTime(1100);

    // Should allow new requests in new window
    expect(await algorithm.isHit('user1')).toBe(false);
  });

  it('should track counters independently per key', async () => {
    const algorithm = new FixedWindowAlgorithm(store, config);

    // User1 makes 3 requests
    for (let i = 0; i < 3; i++) {
      await algorithm.trackHit('user1');
    }

    expect(await algorithm.isHit('user1')).toBe(true);

    // User2 should still be allowed
    expect(await algorithm.isHit('user2')).toBe(false);
  });

  it('should handle window boundaries correctly', async () => {
    const algorithm = new FixedWindowAlgorithm(store, config);

    // Make 2 requests
    await algorithm.trackHit('user1');
    await algorithm.trackHit('user1');

    // Wait 600ms (still in same window)
    vi.advanceTimersByTime(600);

    // Make 1 more request (total 3 in window)
    await algorithm.trackHit('user1');

    // Advance time slightly to ensure counter is stored
    vi.advanceTimersByTime(1);

    // Should be at limit
    expect(await algorithm.isHit('user1')).toBe(true);

    // Wait for window to expire
    vi.advanceTimersByTime(500);

    // New window, counter should reset
    expect(await algorithm.isHit('user1')).toBe(false);
  });

  it('should allow burst at window boundary', async () => {
    const algorithm = new FixedWindowAlgorithm(store, config);

    // Make 3 requests at end of window
    for (let i = 0; i < 3; i++) {
      await algorithm.trackHit('user1');
    }

    expect(await algorithm.isHit('user1')).toBe(true);

    // Wait for new window
    vi.advanceTimersByTime(1100);

    // Can make 3 more requests immediately (burst of 6 total)
    for (let i = 0; i < 3; i++) {
      expect(await algorithm.isHit('user1')).toBe(false);
      await algorithm.trackHit('user1');
    }

    expect(await algorithm.isHit('user1')).toBe(true);
  });

  it('should reset correctly', async () => {
    const algorithm = new FixedWindowAlgorithm(store, config);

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
