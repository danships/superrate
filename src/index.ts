// Core exports
export { RateLimit } from './rate-limit.js';

// Type exports
export type { RateLimitConfig, RateLimitStore, HitRecord, BucketState, WindowCounter } from './types.js';

export {
  type RateLimitAlgorithm,
  BaseRateLimitAlgorithm,
  SlidingWindowAlgorithm,
  TokenBucketAlgorithm,
  LeakyBucketAlgorithm,
  FixedWindowAlgorithm,
  SlidingWindowCounterAlgorithm,
} from './algorithms/index.js';

// Store exports
export { MemoryRateLimitStore } from './stores/memory-store.js';
export { SqliteRateLimitStore } from './stores/sqlite-store.js';
export { RedisRateLimitStore } from './stores/redis-store.js';
