import { Pool } from 'pg';
import { logger } from './logger';

const MIGRATION_SQL = `
  CREATE TABLE IF NOT EXISTS urls (
    id           SERIAL PRIMARY KEY,
    short_code   VARCHAR(20) UNIQUE NOT NULL,
    original_url TEXT NOT NULL,
    user_id      VARCHAR(255),
    click_count  BIGINT DEFAULT 0,
    expires_at   TIMESTAMPTZ,
    created_at   TIMESTAMPTZ DEFAULT NOW()
  );

  -- Index for fast short_code lookups (O(log n))
  CREATE INDEX IF NOT EXISTS idx_urls_short_code ON urls(short_code);

  -- Index for user deduplication queries
  CREATE INDEX IF NOT EXISTS idx_urls_user_original ON urls(user_id, original_url);

  -- Index for cleanup jobs (expired URLs)
  CREATE INDEX IF NOT EXISTS idx_urls_expires_at ON urls(expires_at) WHERE expires_at IS NOT NULL;

  -- Analytics table for per-click tracking at scale
  CREATE TABLE IF NOT EXISTS click_events (
    id         BIGSERIAL PRIMARY KEY,
    short_code VARCHAR(20) NOT NULL,
    ip_hash    VARCHAR(64),   -- hashed for privacy (GDPR)
    user_agent TEXT,
    referer    TEXT,
    country    VARCHAR(2),
    clicked_at TIMESTAMPTZ DEFAULT NOW()
  );

  CREATE INDEX IF NOT EXISTS idx_clicks_short_code ON click_events(short_code);
  CREATE INDEX IF NOT EXISTS idx_clicks_time ON click_events(clicked_at);
`;

export async function runMigrations(db: Pool): Promise<void> {
    try {
        await db.query(MIGRATION_SQL);
        logger.info('✅ Database migrations completed');
    } catch (err) {
        logger.error('❌ Migration failed', err);
        throw err;
    }
}
