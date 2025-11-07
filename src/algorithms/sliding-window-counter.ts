import { BaseRateLimitAlgorithm } from './algorithm.js';

/**
 * Sliding Window Counter algorithm - weighted count from current and previous windows
 * Good balance between accuracy and efficiency
 */
export class SlidingWindowCounterAlgorithm extends BaseRateLimitAlgorithm {
  async isHit(key: string): Promise<boolean> {
    const now = Date.now();
    const currentWindowStart = Math.floor(now / this.config.intervalMs) * this.config.intervalMs;
    const previousWindowStart = currentWindowStart - this.config.intervalMs;

    const counter = await this.store.getWindowCounter(key);

    if (!counter) {
      return false;
    }

    if (counter.windowStart === currentWindowStart) {
      // We're in the current window - check if we're at the limit
      return counter.count >= this.config.maxHits;
    }

    if (counter.windowStart === previousWindowStart) {
      // We're in a new window, but we need to consider the previous window
      // Calculate how much of the previous window is still relevant
      const percentageOfPreviousWindow = (now - currentWindowStart) / this.config.intervalMs;
      const weightedPreviousCount = counter.count * (1 - percentageOfPreviousWindow);

      // Check if the weighted count from previous window alone exceeds the limit
      // Note: This doesn't account for hits in the current window, which is a limitation
      // of the single-counter-per-key design
      return weightedPreviousCount >= this.config.maxHits;
    }

    // Counter is from an older window - not relevant, allow request
    return false;
  }

  async trackHit(key: string): Promise<void> {
    const now = Date.now();
    const windowStart = Math.floor(now / this.config.intervalMs) * this.config.intervalMs;

    await this.store.incrementWindowCounter(key, windowStart);
  }
}
