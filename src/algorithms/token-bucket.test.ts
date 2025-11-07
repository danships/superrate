import { describe, it, expect, beforeEach } from 'vitest';
import { TokenBucketAlgorithm } from './token-bucket.js';
import { MemoryRateLimitStore } from '../stores/memory-store.js';
import type { RateLimitConfig } from '../types.js';

describe('TokenBucketAlgorithm', () => {
  let store: MemoryRateLimitStore;
  let config: RateLimitConfig;

  beforeEach(() => {
    store = new MemoryRateLimitStore();
    config = {
      maxHits: 3,
      intervalMs: 1000,
      algorithm: 'token-bucket',
    };
  });

  it('should allow initial burst of requests', async () => {
    const algorithm = new TokenBucketAlgorithm(store, config);

    // Should allow maxHits requests immediately
    for (let i = 0; i < 3; i++) {
      expect(await algorithm.isHit('user1')).toBe(false);
      await algorithm.trackHit('user1');
    }

    // 4th request should be blocked
    expect(await algorithm.isHit('user1')).toBe(true);
  });

  it('should refill tokens over time', async () => {
    const algorithm = new TokenBucketAlgorithm(store, config);

    // Consume all tokens
    for (let i = 0; i < 3; i++) {
      await algorithm.trackHit('user1');
    }

    expect(await algorithm.isHit('user1')).toBe(true);

    // Wait for tokens to refill (1 second = 3 tokens)
    await new Promise((resolve) => setTimeout(resolve, 1100));

    // Should have tokens again
    expect(await algorithm.isHit('user1')).toBe(false);
  });

  it('should refill tokens gradually', async () => {
    const algorithm = new TokenBucketAlgorithm(store, config);

    // Consume all tokens
    for (let i = 0; i < 3; i++) {
      await algorithm.trackHit('user1');
    }

    expect(await algorithm.isHit('user1')).toBe(true);

    // Wait for partial refill (500ms = ~1.5 tokens)
    await new Promise((resolve) => setTimeout(resolve, 500));

    // Should have at least 1 token
    expect(await algorithm.isHit('user1')).toBe(false);
    await algorithm.trackHit('user1');

    // Should be blocked again
    expect(await algorithm.isHit('user1')).toBe(true);
  });

  it('should cap tokens at maxHits', async () => {
    const algorithm = new TokenBucketAlgorithm(store, config);

    // Make 1 request
    await algorithm.trackHit('user1');

    // Wait for more than interval (should refill to max, not exceed)
    await new Promise((resolve) => setTimeout(resolve, 2000));

    // Should only have maxHits tokens, not more
    for (let i = 0; i < 3; i++) {
      expect(await algorithm.isHit('user1')).toBe(false);
      await algorithm.trackHit('user1');
    }

    expect(await algorithm.isHit('user1')).toBe(true);
  });

  it('should track tokens independently per key', async () => {
    const algorithm = new TokenBucketAlgorithm(store, config);

    // User1 consumes all tokens
    for (let i = 0; i < 3; i++) {
      await algorithm.trackHit('user1');
    }

    expect(await algorithm.isHit('user1')).toBe(true);

    // User2 should have full bucket
    expect(await algorithm.isHit('user2')).toBe(false);
  });

  it('should reset correctly', async () => {
    const algorithm = new TokenBucketAlgorithm(store, config);

    // Consume all tokens
    for (let i = 0; i < 3; i++) {
      await algorithm.trackHit('user1');
    }

    expect(await algorithm.isHit('user1')).toBe(true);

    // Reset
    await algorithm.reset('user1');

    // Should have full bucket again
    expect(await algorithm.isHit('user1')).toBe(false);
  });
});
