import Database from 'better-sqlite3';
import type { RateLimitStore, BucketState, WindowCounter } from '../types.js';

/**
 * SQLite-based rate limit store
 * Suitable for persistent storage in single-server applications
 */
export class SqliteRateLimitStore implements RateLimitStore {
  private db: Database.Database;

  constructor(dbPath = ':memory:') {
    this.db = new Database(dbPath);
    this.initializeDatabase();
  }

  private initializeDatabase(): void {
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS rate_limit_hits (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        key TEXT NOT NULL,
        timestamp INTEGER NOT NULL,
        created_at INTEGER DEFAULT (strftime('%s', 'now'))
      );
      CREATE INDEX IF NOT EXISTS idx_key_timestamp ON rate_limit_hits(key, timestamp);
      
      CREATE TABLE IF NOT EXISTS rate_limit_buckets (
        key TEXT PRIMARY KEY,
        tokens REAL NOT NULL,
        last_refill INTEGER NOT NULL
      );
      
      CREATE TABLE IF NOT EXISTS rate_limit_windows (
        key TEXT PRIMARY KEY,
        count INTEGER NOT NULL,
        window_start INTEGER NOT NULL
      );
    `);
  }

  async getHits(key: string, windowStart: number): Promise<number> {
    const stmt = this.db.prepare(`
      SELECT COUNT(*) as count 
      FROM rate_limit_hits 
      WHERE key = ? AND timestamp >= ?
    `);
    const result = stmt.get(key, windowStart) as { count: number };
    return result.count;
  }

  async recordHit(key: string, timestamp: number): Promise<void> {
    const stmt = this.db.prepare(`
      INSERT INTO rate_limit_hits (key, timestamp) 
      VALUES (?, ?)
    `);
    stmt.run(key, timestamp);
  }

  async reset(key: string): Promise<void> {
    const deleteHits = this.db.prepare('DELETE FROM rate_limit_hits WHERE key = ?');
    const deleteBuckets = this.db.prepare('DELETE FROM rate_limit_buckets WHERE key = ?');
    const deleteWindows = this.db.prepare('DELETE FROM rate_limit_windows WHERE key = ?');

    deleteHits.run(key);
    deleteBuckets.run(key);
    deleteWindows.run(key);
  }

  async cleanup(olderThan: number): Promise<void> {
    const stmt = this.db.prepare('DELETE FROM rate_limit_hits WHERE timestamp < ?');
    stmt.run(olderThan);
  }

  async getBucketState(key: string): Promise<BucketState | null> {
    const stmt = this.db.prepare(`
      SELECT tokens, last_refill as lastRefill
      FROM rate_limit_buckets
      WHERE key = ?
    `);
    const result = stmt.get(key) as BucketState | undefined;
    return result || null;
  }

  async setBucketState(key: string, state: BucketState): Promise<void> {
    const stmt = this.db.prepare(`
      INSERT INTO rate_limit_buckets (key, tokens, last_refill)
      VALUES (?, ?, ?)
      ON CONFLICT(key) DO UPDATE SET
        tokens = excluded.tokens,
        last_refill = excluded.last_refill
    `);
    stmt.run(key, state.tokens, state.lastRefill);
  }

  async getWindowCounter(key: string): Promise<WindowCounter | null> {
    const stmt = this.db.prepare(`
      SELECT count, window_start as windowStart
      FROM rate_limit_windows
      WHERE key = ?
    `);
    const result = stmt.get(key) as WindowCounter | undefined;
    return result || null;
  }

  async setWindowCounter(key: string, counter: WindowCounter): Promise<void> {
    const stmt = this.db.prepare(`
      INSERT INTO rate_limit_windows (key, count, window_start)
      VALUES (?, ?, ?)
      ON CONFLICT(key) DO UPDATE SET
        count = excluded.count,
        window_start = excluded.window_start
    `);
    stmt.run(key, counter.count, counter.windowStart);
  }

  async incrementWindowCounter(key: string, windowStart: number): Promise<{ count: number; windowStart: number }> {
    const existing = await this.getWindowCounter(key);

    if (!existing || existing.windowStart !== windowStart) {
      // New window
      const newCounter = { count: 1, windowStart };
      await this.setWindowCounter(key, newCounter);
      return newCounter;
    }

    // Increment existing window
    const stmt = this.db.prepare(`
      UPDATE rate_limit_windows
      SET count = count + 1
      WHERE key = ? AND window_start = ?
    `);
    stmt.run(key, windowStart);

    return { count: existing.count + 1, windowStart };
  }

  /**
   * Close the database connection
   */
  close(): void {
    this.db.close();
  }
}
