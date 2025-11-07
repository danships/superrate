import { BaseRateLimitAlgorithm } from './algorithm.js';

/**
 * Token Bucket algorithm - tokens refill at constant rate
 * Allows controlled bursts while maintaining average rate
 */
export class TokenBucketAlgorithm extends BaseRateLimitAlgorithm {
  async isHit(key: string): Promise<boolean> {
    const now = Date.now();
    const state = await this.store.getBucketState(key);

    if (!state) {
      // First request - bucket is full
      return false;
    }

    // Calculate tokens to add based on time elapsed
    const elapsed = now - state.lastRefill;
    const tokensToAdd = (elapsed / this.config.intervalMs) * this.config.maxHits;
    const currentTokens = Math.min(this.config.maxHits, state.tokens + tokensToAdd);

    return currentTokens < 1;
  }

  async trackHit(key: string): Promise<void> {
    const now = Date.now();
    const state = await this.store.getBucketState(key);

    if (!state) {
      // First request - consume one token from full bucket
      await this.store.setBucketState(key, {
        tokens: this.config.maxHits - 1,
        lastRefill: now,
      });
      return;
    }

    // Calculate tokens to add based on time elapsed
    const elapsed = now - state.lastRefill;
    const tokensToAdd = (elapsed / this.config.intervalMs) * this.config.maxHits;
    const currentTokens = Math.min(this.config.maxHits, state.tokens + tokensToAdd);

    // Consume one token
    await this.store.setBucketState(key, {
      tokens: currentTokens - 1,
      lastRefill: now,
    });
  }
}
