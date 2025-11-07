import { BaseRateLimitAlgorithm } from './algorithm.js';

/**
 * Fixed Window algorithm - simple counter that resets at fixed intervals
 * Most efficient but can allow 2x rate at window boundaries
 */
export class FixedWindowAlgorithm extends BaseRateLimitAlgorithm {
  async isHit(key: string): Promise<boolean> {
    const now = Date.now();
    const windowStart = Math.floor(now / this.config.intervalMs) * this.config.intervalMs;
    const counter = await this.store.getWindowCounter(key);

    if (!counter) {
      return false;
    }

    // Check if we're in the same window
    if (counter.windowStart === windowStart) {
      // If we're at or over the limit, we've hit it
      return counter.count >= this.config.maxHits;
    }

    // Different window - not hit (counter is for old window)
    return false;
  }

  async trackHit(key: string): Promise<void> {
    const now = Date.now();
    const windowStart = Math.floor(now / this.config.intervalMs) * this.config.intervalMs;

    await this.store.incrementWindowCounter(key, windowStart);
  }
}
