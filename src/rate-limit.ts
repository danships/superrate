import type { RateLimitConfig, RateLimitStore } from './types.js';
import type { RateLimitAlgorithm } from './algorithms/index.js';
import {
  SlidingWindowAlgorithm,
  TokenBucketAlgorithm,
  LeakyBucketAlgorithm,
  FixedWindowAlgorithm,
  SlidingWindowCounterAlgorithm,
} from './algorithms/index.js';

/**
 * Core rate limiting class that manages rate limits using a pluggable storage adapter
 */
export class RateLimit {
  private store: RateLimitStore;
  private config: RateLimitConfig;
  private algorithm: RateLimitAlgorithm;

  constructor(store: RateLimitStore, config: RateLimitConfig) {
    this.store = store;
    this.config = {
      algorithm: 'sliding-window',
      ...config,
    };

    // Set default leak rate for leaky-bucket
    if (this.config.algorithm === 'leaky-bucket' && this.config.leakRate === undefined) {
      this.config.leakRate = this.config.maxHits / (this.config.intervalMs / 1000);
    }

    this.algorithm = this.createAlgorithm();
  }

  private createAlgorithm(): RateLimitAlgorithm {
    switch (this.config.algorithm) {
      case 'sliding-window':
        return new SlidingWindowAlgorithm(this.store, this.config);
      case 'token-bucket':
        return new TokenBucketAlgorithm(this.store, this.config);
      case 'leaky-bucket':
        return new LeakyBucketAlgorithm(this.store, this.config);
      case 'fixed-window':
        return new FixedWindowAlgorithm(this.store, this.config);
      case 'sliding-window-counter':
        return new SlidingWindowCounterAlgorithm(this.store, this.config);
      default:
        return new SlidingWindowAlgorithm(this.store, this.config);
    }
  }

  /**
   * Check if the rate limit has been hit for a given key
   * @param key - The identifier to check (e.g., user ID, IP address)
   * @returns true if rate limit is exceeded, false otherwise
   */
  async isHit(key: string): Promise<boolean> {
    return this.algorithm.isHit(key);
  }

  /**
   * Track a hit for a given key
   * @param key - The identifier to track
   */
  async trackHit(key: string): Promise<void> {
    return this.algorithm.trackHit(key);
  }

  /**
   * Reset the rate limit for a given key
   * @param key - The identifier to reset
   */
  async reset(key: string): Promise<void> {
    await this.store.reset(key);
  }

  /**
   * Check and track in one operation - returns true if allowed, false if rate limited
   * @param key - The identifier to check and track
   * @returns true if the request is allowed, false if rate limited
   */
  async attempt(key: string): Promise<boolean> {
    const isRateLimited = await this.isHit(key);
    if (isRateLimited) {
      return false;
    }
    await this.trackHit(key);
    return true;
  }
}
