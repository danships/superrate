import { BaseRateLimitAlgorithm } from './algorithm.js';

/**
 * Leaky Bucket algorithm - processes requests at constant rate
 * Smooths out bursts by queuing excess requests
 */
export class LeakyBucketAlgorithm extends BaseRateLimitAlgorithm {
  private getLeakRate(): number {
    return this.config.leakRate || this.config.maxHits / (this.config.intervalMs / 1000);
  }

  async isHit(key: string): Promise<boolean> {
    const now = Date.now();
    const state = await this.store.getBucketState(key);

    if (!state) {
      // First request - bucket is empty, can accept request
      return false;
    }

    // Calculate requests that have leaked out
    const elapsed = (now - state.lastRefill) / 1000; // Convert to seconds
    const leaked = elapsed * this.getLeakRate();
    const currentQueue = Math.max(0, state.tokens - leaked);

    // Check if bucket would be full after adding another request
    // If currentQueue >= maxHits, we can't add another request
    return currentQueue >= this.config.maxHits;
  }

  async trackHit(key: string): Promise<void> {
    const now = Date.now();
    const state = await this.store.getBucketState(key);

    if (!state) {
      // First request - add to empty bucket
      await this.store.setBucketState(key, {
        tokens: 1,
        lastRefill: now,
      });
      return;
    }

    // Calculate requests that have leaked out
    const elapsed = (now - state.lastRefill) / 1000; // Convert to seconds
    const leaked = elapsed * this.getLeakRate();
    const currentQueue = Math.max(0, state.tokens - leaked);

    // Add new request to queue
    await this.store.setBucketState(key, {
      tokens: currentQueue + 1,
      lastRefill: now,
    });
  }
}
