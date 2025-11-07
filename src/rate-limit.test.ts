import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { RateLimit } from './rate-limit.js';
import { MemoryRateLimitStore } from './stores/memory-store.js';

describe('RateLimit - Sliding Window (default)', () => {
  let rateLimit: RateLimit;
  let store: MemoryRateLimitStore;

  beforeEach(() => {
    store = new MemoryRateLimitStore();
    rateLimit = new RateLimit(store, {
      maxHits: 3,
      intervalMs: 1000,
    });
  });

  it('should allow requests under the limit', async () => {
    expect(await rateLimit.isHit('user1')).toBe(false);
    await rateLimit.trackHit('user1');
    expect(await rateLimit.isHit('user1')).toBe(false);
    await rateLimit.trackHit('user1');
    expect(await rateLimit.isHit('user1')).toBe(false);
  });

  it('should block requests over the limit', async () => {
    await rateLimit.trackHit('user1');
    await rateLimit.trackHit('user1');
    await rateLimit.trackHit('user1');
    expect(await rateLimit.isHit('user1')).toBe(true);
  });

  it('should reset rate limit for a key', async () => {
    await rateLimit.trackHit('user1');
    await rateLimit.trackHit('user1');
    await rateLimit.trackHit('user1');
    expect(await rateLimit.isHit('user1')).toBe(true);

    await rateLimit.reset('user1');
    expect(await rateLimit.isHit('user1')).toBe(false);
  });

  it('should handle multiple keys independently', async () => {
    await rateLimit.trackHit('user1');
    await rateLimit.trackHit('user1');
    await rateLimit.trackHit('user1');

    expect(await rateLimit.isHit('user1')).toBe(true);
    expect(await rateLimit.isHit('user2')).toBe(false);
  });

  it('should allow requests after interval expires', async () => {
    const shortRateLimit = new RateLimit(store, {
      maxHits: 2,
      intervalMs: 100,
    });

    await shortRateLimit.trackHit('user1');
    await shortRateLimit.trackHit('user1');
    expect(await shortRateLimit.isHit('user1')).toBe(true);

    // Wait for interval to expire
    await new Promise((resolve) => setTimeout(resolve, 150));
    expect(await shortRateLimit.isHit('user1')).toBe(false);
  });

  it('should handle attempt method correctly', async () => {
    expect(await rateLimit.attempt('user1')).toBe(true);
    expect(await rateLimit.attempt('user1')).toBe(true);
    expect(await rateLimit.attempt('user1')).toBe(true);
    expect(await rateLimit.attempt('user1')).toBe(false);
  });
});

describe('RateLimit - Token Bucket', () => {
  let rateLimit: RateLimit;
  let store: MemoryRateLimitStore;

  beforeEach(() => {
    store = new MemoryRateLimitStore();
    rateLimit = new RateLimit(store, {
      maxHits: 5,
      intervalMs: 1000,
      algorithm: 'token-bucket',
    });
  });

  it('should allow requests when tokens are available', async () => {
    expect(await rateLimit.attempt('user1')).toBe(true);
    expect(await rateLimit.attempt('user1')).toBe(true);
    expect(await rateLimit.attempt('user1')).toBe(true);
  });

  it('should block requests when tokens are exhausted', async () => {
    for (let i = 0; i < 5; i++) {
      expect(await rateLimit.attempt('user1')).toBe(true);
    }
    expect(await rateLimit.attempt('user1')).toBe(false);
  });

  it('should refill tokens over time', async () => {
    // Exhaust tokens
    for (let i = 0; i < 5; i++) {
      await rateLimit.trackHit('user1');
    }
    expect(await rateLimit.isHit('user1')).toBe(true);

    // Wait for partial refill (50% of interval = 2.5 tokens)
    await new Promise((resolve) => setTimeout(resolve, 500));
    expect(await rateLimit.isHit('user1')).toBe(false);
    expect(await rateLimit.attempt('user1')).toBe(true);
    expect(await rateLimit.attempt('user1')).toBe(true);
  });

  it('should reset bucket state', async () => {
    for (let i = 0; i < 5; i++) {
      await rateLimit.trackHit('user1');
    }
    expect(await rateLimit.isHit('user1')).toBe(true);

    await rateLimit.reset('user1');
    expect(await rateLimit.isHit('user1')).toBe(false);
  });
});

describe('RateLimit - Leaky Bucket', () => {
  let rateLimit: RateLimit;
  let store: MemoryRateLimitStore;

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout'] });
    store = new MemoryRateLimitStore();
    rateLimit = new RateLimit(store, {
      maxHits: 5,
      intervalMs: 1000,
      algorithm: 'leaky-bucket',
      leakRate: 2, // 2 requests per second
    });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('should allow requests when bucket is not full', async () => {
    expect(await rateLimit.attempt('user1')).toBe(true);
    expect(await rateLimit.attempt('user1')).toBe(true);
    expect(await rateLimit.attempt('user1')).toBe(true);
  });

  it('should block requests when bucket is full', async () => {
    for (let i = 0; i < 5; i++) {
      expect(await rateLimit.attempt('user1')).toBe(true);
    }
    expect(await rateLimit.attempt('user1')).toBe(false);
  });

  it('should leak requests over time', async () => {
    // Fill bucket
    for (let i = 0; i < 5; i++) {
      await rateLimit.trackHit('user1');
    }
    expect(await rateLimit.isHit('user1')).toBe(true);

    // Wait for leak (0.5s * 2 req/s = 1 request leaked)
    vi.advanceTimersByTime(500);
    expect(await rateLimit.isHit('user1')).toBe(false);
  });
});

describe('RateLimit - Fixed Window', () => {
  let rateLimit: RateLimit;
  let store: MemoryRateLimitStore;

  beforeEach(() => {
    store = new MemoryRateLimitStore();
    rateLimit = new RateLimit(store, {
      maxHits: 3,
      intervalMs: 1000,
      algorithm: 'fixed-window',
    });
  });

  it('should allow requests within window', async () => {
    expect(await rateLimit.attempt('user1')).toBe(true);
    expect(await rateLimit.attempt('user1')).toBe(true);
    expect(await rateLimit.attempt('user1')).toBe(true);
  });

  it('should block requests over limit in same window', async () => {
    await rateLimit.trackHit('user1');
    await rateLimit.trackHit('user1');
    await rateLimit.trackHit('user1');
    expect(await rateLimit.isHit('user1')).toBe(true);
  });

  it('should reset counter in new window', async () => {
    const shortRateLimit = new RateLimit(store, {
      maxHits: 2,
      intervalMs: 100,
      algorithm: 'fixed-window',
    });

    await shortRateLimit.trackHit('user1');
    await shortRateLimit.trackHit('user1');
    expect(await shortRateLimit.isHit('user1')).toBe(true);

    // Wait for new window
    await new Promise((resolve) => setTimeout(resolve, 150));
    expect(await shortRateLimit.isHit('user1')).toBe(false);
  });
});

describe('RateLimit - Sliding Window Counter', () => {
  let rateLimit: RateLimit;
  let store: MemoryRateLimitStore;

  beforeEach(() => {
    store = new MemoryRateLimitStore();
    rateLimit = new RateLimit(store, {
      maxHits: 3,
      intervalMs: 1000,
      algorithm: 'sliding-window-counter',
    });
  });

  it('should allow requests within limit', async () => {
    expect(await rateLimit.attempt('user1')).toBe(true);
    expect(await rateLimit.attempt('user1')).toBe(true);
    expect(await rateLimit.attempt('user1')).toBe(true);
  });

  it('should block requests over limit', async () => {
    await rateLimit.trackHit('user1');
    await rateLimit.trackHit('user1');
    await rateLimit.trackHit('user1');
    expect(await rateLimit.isHit('user1')).toBe(true);
  });

  it('should use weighted count from previous window', async () => {
    const shortRateLimit = new RateLimit(store, {
      maxHits: 5,
      intervalMs: 100,
      algorithm: 'sliding-window-counter',
    });

    // Fill previous window
    for (let i = 0; i < 5; i++) {
      await shortRateLimit.trackHit('user1');
    }

    // Wait for new window (but previous window still has weight)
    await new Promise((resolve) => setTimeout(resolve, 110));

    // Should consider weighted previous window
    expect(await shortRateLimit.isHit('user1')).toBe(false);
  });
});
