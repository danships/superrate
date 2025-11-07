import type { RateLimitStore, BucketState, WindowCounter } from '../types.js';

interface HitEntry {
  timestamps: number[];
}

/**
 * In-memory rate limit store
 * Suitable for single-process applications or testing
 */
export class MemoryRateLimitStore implements RateLimitStore {
  private hits: Map<string, HitEntry>;
  private buckets: Map<string, BucketState>;
  private windows: Map<string, WindowCounter>;

  constructor() {
    this.hits = new Map();
    this.buckets = new Map();
    this.windows = new Map();
  }

  async getHits(key: string, windowStart: number): Promise<number> {
    const entry = this.hits.get(key);
    if (!entry) {
      return 0;
    }

    // Filter timestamps within the window
    const validTimestamps = entry.timestamps.filter((ts) => ts >= windowStart);

    // Update the entry to remove old timestamps
    if (validTimestamps.length !== entry.timestamps.length) {
      entry.timestamps = validTimestamps;
    }

    return validTimestamps.length;
  }

  async recordHit(key: string, timestamp: number): Promise<void> {
    const entry = this.hits.get(key);
    if (entry) {
      entry.timestamps.push(timestamp);
    } else {
      this.hits.set(key, { timestamps: [timestamp] });
    }
  }

  async reset(key: string): Promise<void> {
    this.hits.delete(key);
    this.buckets.delete(key);
    this.windows.delete(key);
  }

  async cleanup(olderThan: number): Promise<void> {
    for (const [key, entry] of this.hits.entries()) {
      entry.timestamps = entry.timestamps.filter((ts) => ts >= olderThan);
      if (entry.timestamps.length === 0) {
        this.hits.delete(key);
      }
    }
  }

  async getBucketState(key: string): Promise<BucketState | null> {
    return this.buckets.get(key) || null;
  }

  async setBucketState(key: string, state: BucketState): Promise<void> {
    this.buckets.set(key, state);
  }

  async getWindowCounter(key: string): Promise<WindowCounter | null> {
    return this.windows.get(key) || null;
  }

  async setWindowCounter(key: string, counter: WindowCounter): Promise<void> {
    this.windows.set(key, counter);
  }

  async incrementWindowCounter(key: string, windowStart: number): Promise<{ count: number; windowStart: number }> {
    const existing = this.windows.get(key);

    if (!existing || existing.windowStart !== windowStart) {
      // New window
      const newCounter = { count: 1, windowStart };
      this.windows.set(key, newCounter);
      return newCounter;
    }

    // Increment existing window
    existing.count++;
    return existing;
  }
}
