/**
 * Available rate limiting algorithms
 */
export type RateLimitAlgorithm =
  | 'sliding-window' // Tracks individual hits with timestamps (most accurate)
  | 'token-bucket' // Tokens refill at constant rate, requests consume tokens
  | 'leaky-bucket' // Processes requests at constant rate, queues excess
  | 'fixed-window' // Simple counter that resets at fixed intervals
  | 'sliding-window-counter'; // Weighted count from current and previous windows

/**
 * Configuration options for rate limiting
 */
export interface RateLimitConfig {
  /**
   * Maximum number of hits allowed within the interval
   */
  maxHits: number;

  /**
   * Interval duration in milliseconds
   */
  intervalMs: number;

  /**
   * Rate limiting algorithm to use
   * @default "sliding-window"
   */
  algorithm?: RateLimitAlgorithm;

  /**
   * For leaky-bucket: rate at which requests are processed (requests per second)
   * @default maxHits / (intervalMs / 1000)
   */
  leakRate?: number;
}

/**
 * Represents a hit record with timestamp
 */
export interface HitRecord {
  key: string;
  timestamp: number;
  count: number;
}

/**
 * Bucket state for token-bucket and leaky-bucket algorithms
 */
export interface BucketState {
  tokens: number; // Current tokens (token-bucket) or queued requests (leaky-bucket)
  lastRefill: number; // Last refill/leak timestamp
}

/**
 * Window counter state for fixed-window and sliding-window-counter algorithms
 */
export interface WindowCounter {
  count: number;
  windowStart: number;
}

/**
 * Interface for rate limit storage adapters
 */
export interface RateLimitStore {
  /**
   * Get the current hit count for a key within the current interval (sliding-window)
   */
  getHits(key: string, windowStart: number): Promise<number>;

  /**
   * Record a hit for a key (sliding-window)
   */
  recordHit(key: string, timestamp: number): Promise<void>;

  /**
   * Reset all hits for a key
   */
  reset(key: string): Promise<void>;

  /**
   * Clean up expired records (optional optimization)
   */
  cleanup?(olderThan: number): Promise<void>;

  /**
   * Get bucket state for token-bucket or leaky-bucket
   */
  getBucketState(key: string): Promise<BucketState | null>;

  /**
   * Set bucket state for token-bucket or leaky-bucket
   */
  setBucketState(key: string, state: BucketState): Promise<void>;

  /**
   * Get window counter for fixed-window or sliding-window-counter
   */
  getWindowCounter(key: string): Promise<WindowCounter | null>;

  /**
   * Set window counter for fixed-window or sliding-window-counter
   */
  setWindowCounter(key: string, counter: WindowCounter): Promise<void>;

  /**
   * Increment window counter atomically
   */
  incrementWindowCounter(key: string, windowStart: number): Promise<{ count: number; windowStart: number }>;
}
