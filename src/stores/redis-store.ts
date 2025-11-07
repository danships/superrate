import { createClient, type RedisClientType } from 'redis';
import type { RateLimitStore, BucketState, WindowCounter } from '../types.js';

/**
 * Redis-based rate limit store
 * Suitable for distributed applications with multiple servers
 */
export class RedisRateLimitStore implements RateLimitStore {
  private client: RedisClientType;
  private connected = false;

  constructor(redisUrl?: string) {
    this.client = createClient({
      url: redisUrl || 'redis://localhost:6379',
    });

    this.client.on('error', (err) => {
      console.error('Redis Client Error', err);
    });
  }

  /**
   * Connect to Redis
   */
  async connect(): Promise<void> {
    if (!this.connected) {
      try {
        // Check if already open before connecting
        if (this.client.isOpen) {
          this.connected = true;
          return;
        }
        await this.client.connect();
        this.connected = true;
      } catch (error) {
        this.connected = false;
        throw error;
      }
    }
  }

  /**
   * Disconnect from Redis
   */
  async disconnect(): Promise<void> {
    if (this.connected && this.client.isOpen) {
      try {
        await this.client.quit();
      } finally {
        this.connected = false;
      }
    }
  }

  private getKey(key: string, prefix = 'hits'): string {
    return `rate_limit:${prefix}:${key}`;
  }

  async getHits(key: string, windowStart: number): Promise<number> {
    await this.connect();
    const redisKey = this.getKey(key, 'hits');

    // Remove old entries and count remaining
    await this.client.zRemRangeByScore(redisKey, 0, windowStart - 1);
    const count = await this.client.zCard(redisKey);

    return count;
  }

  async recordHit(key: string, timestamp: number): Promise<void> {
    await this.connect();
    const redisKey = this.getKey(key, 'hits');

    // Add timestamp to sorted set with score = timestamp
    await this.client.zAdd(redisKey, {
      score: timestamp,
      value: `${timestamp}-${Math.random()}`, // Ensure uniqueness
    });

    // Set expiration to prevent memory leaks (2x the typical window)
    await this.client.expire(redisKey, 3600);
  }

  async reset(key: string): Promise<void> {
    await this.connect();
    await this.client.del(this.getKey(key, 'hits'));
    await this.client.del(this.getKey(key, 'bucket'));
    await this.client.del(this.getKey(key, 'window'));
  }

  async cleanup(olderThan: number): Promise<void> {
    await this.connect();

    // Get all rate limit keys
    const keys = await this.client.keys('rate_limit:hits:*');

    // Remove old entries from each key
    for (const key of keys) {
      await this.client.zRemRangeByScore(key, 0, olderThan - 1);

      // Delete key if empty
      const count = await this.client.zCard(key);
      if (count === 0) {
        await this.client.del(key);
      }
    }
  }

  async getBucketState(key: string): Promise<BucketState | null> {
    await this.connect();
    const redisKey = this.getKey(key, 'bucket');
    const data = await this.client.hGetAll(redisKey);

    if (!data.tokens || !data.lastRefill) {
      return null;
    }

    return {
      tokens: Number.parseFloat(data.tokens),
      lastRefill: Number.parseInt(data.lastRefill, 10),
    };
  }

  async setBucketState(key: string, state: BucketState): Promise<void> {
    await this.connect();
    const redisKey = this.getKey(key, 'bucket');

    await this.client.hSet(redisKey, {
      tokens: state.tokens.toString(),
      lastRefill: state.lastRefill.toString(),
    });

    // Set expiration to prevent memory leaks
    await this.client.expire(redisKey, 3600);
  }

  async getWindowCounter(key: string): Promise<WindowCounter | null> {
    await this.connect();
    const redisKey = this.getKey(key, 'window');
    const data = await this.client.hGetAll(redisKey);

    if (!data.count || !data.windowStart) {
      return null;
    }

    return {
      count: Number.parseInt(data.count, 10),
      windowStart: Number.parseInt(data.windowStart, 10),
    };
  }

  async setWindowCounter(key: string, counter: WindowCounter): Promise<void> {
    await this.connect();
    const redisKey = this.getKey(key, 'window');

    await this.client.hSet(redisKey, {
      count: counter.count.toString(),
      windowStart: counter.windowStart.toString(),
    });

    // Set expiration to prevent memory leaks
    await this.client.expire(redisKey, 3600);
  }

  async incrementWindowCounter(key: string, windowStart: number): Promise<{ count: number; windowStart: number }> {
    await this.connect();
    const existing = await this.getWindowCounter(key);

    if (!existing || existing.windowStart !== windowStart) {
      // New window
      const newCounter = { count: 1, windowStart };
      await this.setWindowCounter(key, newCounter);
      return newCounter;
    }

    // Increment existing window atomically
    const redisKey = this.getKey(key, 'window');
    const newCount = await this.client.hIncrBy(redisKey, 'count', 1);

    return { count: newCount, windowStart };
  }
}
