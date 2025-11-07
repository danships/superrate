import type { RateLimitConfig, RateLimitStore } from '../types.js';

/**
 * Base interface for rate limiting algorithms
 */
export interface RateLimitAlgorithm {
  /**
   * Check if the rate limit has been hit for a given key
   */
  isHit(key: string): Promise<boolean>;

  /**
   * Track a hit for a given key
   */
  trackHit(key: string): Promise<void>;

  /**
   * Reset the rate limit for a given key
   */
  reset(key: string): Promise<void>;
}

/**
 * Base class for rate limiting algorithms
 */
export abstract class BaseRateLimitAlgorithm implements RateLimitAlgorithm {
  protected store: RateLimitStore;
  protected config: RateLimitConfig;

  constructor(store: RateLimitStore, config: RateLimitConfig) {
    this.store = store;
    this.config = config;
  }

  abstract isHit(key: string): Promise<boolean>;
  abstract trackHit(key: string): Promise<void>;

  /**
   * Reset the rate limit for a given key
   */
  async reset(key: string): Promise<void> {
    await this.store.reset(key);
  }
}
