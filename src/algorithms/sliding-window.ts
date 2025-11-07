import { BaseRateLimitAlgorithm } from './algorithm.js';

/**
 * Sliding Window algorithm - tracks individual hits with timestamps
 * Most accurate but requires more storage
 */
export class SlidingWindowAlgorithm extends BaseRateLimitAlgorithm {
  async isHit(key: string): Promise<boolean> {
    const now = Date.now();
    const windowStart = now - this.config.intervalMs;
    const hits = await this.store.getHits(key, windowStart);
    return hits >= this.config.maxHits;
  }

  async trackHit(key: string): Promise<void> {
    const now = Date.now();
    await this.store.recordHit(key, now);
  }
}
