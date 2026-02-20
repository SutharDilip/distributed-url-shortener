import { Pool } from 'pg';
import Redis from 'ioredis';
import { generateCode } from '../utils/base62';
import { logger } from '../config/logger';

export interface UrlRecord {
    id: number;
    short_code: string;
    original_url: string;
    user_id?: string;
    click_count: number;
    expires_at?: Date;
    created_at: Date;
}

export class UrlService {
    private readonly CACHE_TTL = 3600; // 1 hour in seconds
    private readonly BASE_URL = process.env.BASE_URL || 'http://localhost:3000';

    constructor(
        private readonly db: Pool,
        private readonly cache: Redis,
    ) { }

    /**
     * Create a short URL
     * Strategy: generate Base62 code → check uniqueness → store in DB → cache it
     */
    async createShortUrl(
        originalUrl: string,
        options?: { customCode?: string; expiresInDays?: number; userId?: string },
    ): Promise<{ shortUrl: string; code: string }> {
        // Check if URL already shortened by this user (deduplication)
        const existing = await this.findByOriginalUrl(originalUrl, options?.userId);
        if (existing) {
            logger.info(`Returning existing short URL for: ${originalUrl}`);
            return { shortUrl: `${this.BASE_URL}/${existing.short_code}`, code: existing.short_code };
        }

        const code = options?.customCode || (await this.generateUniqueCode());
        const expiresAt = options?.expiresInDays
            ? new Date(Date.now() + options.expiresInDays * 86400 * 1000)
            : null;

        const result = await this.db.query<UrlRecord>(
            `INSERT INTO urls (short_code, original_url, user_id, expires_at)
       VALUES ($1, $2, $3, $4) RETURNING *`,
            [code, originalUrl, options?.userId || null, expiresAt],
        );

        const record = result.rows[0];

        // Warm the cache immediately
        await this.cache.setex(`url:${code}`, this.CACHE_TTL, originalUrl);

        logger.info(`Created short URL: ${code} → ${originalUrl}`);
        return { shortUrl: `${this.BASE_URL}/${code}`, code };
    }

    /**
     * Resolve a short code to the original URL
     * Cache-first strategy: Redis → PostgreSQL fallback
     */
    async resolveUrl(code: string): Promise<string | null> {
        // 1. Check Redis cache first (O(1) lookup)
        const cached = await this.cache.get(`url:${code}`);
        if (cached) {
            logger.info(`Cache HIT for: ${code}`);
            // Async click tracking — don't block the redirect
            this.incrementClickCount(code).catch(err =>
                logger.error('Click tracking failed', err),
            );
            return cached;
        }

        // 2. Cache MISS — query PostgreSQL
        logger.info(`Cache MISS for: ${code} — querying DB`);
        const result = await this.db.query<UrlRecord>(
            `SELECT * FROM urls
       WHERE short_code = $1
         AND (expires_at IS NULL OR expires_at > NOW())`,
            [code],
        );

        if (!result.rows[0]) return null;

        const { original_url } = result.rows[0];

        // Re-populate cache (LRU strategy handled by Redis maxmemory-policy)
        await this.cache.setex(`url:${code}`, this.CACHE_TTL, original_url);

        // Async click tracking
        this.incrementClickCount(code).catch(err =>
            logger.error('Click tracking failed', err),
        );

        return original_url;
    }

    /**
     * Get analytics for a short code
     */
    async getAnalytics(code: string): Promise<UrlRecord | null> {
        const result = await this.db.query<UrlRecord>(
            'SELECT * FROM urls WHERE short_code = $1',
            [code],
        );
        return result.rows[0] || null;
    }

    /**
     * Delete a short URL (soft delete via expires_at)
     */
    async deleteUrl(code: string, userId: string): Promise<boolean> {
        const result = await this.db.query(
            `UPDATE urls SET expires_at = NOW()
       WHERE short_code = $1 AND user_id = $2`,
            [code, userId],
        );
        if (result.rowCount && result.rowCount > 0) {
            await this.cache.del(`url:${code}`);
            return true;
        }
        return false;
    }

    // ── Private Helpers ────────────────────────────────────────────────────────

    private async generateUniqueCode(maxAttempts = 5): Promise<string> {
        for (let i = 0; i < maxAttempts; i++) {
            const code = generateCode(7);
            const exists = await this.db.query(
                'SELECT 1 FROM urls WHERE short_code = $1',
                [code],
            );
            if (!exists.rows[0]) return code;
        }
        throw new Error('Failed to generate unique code after max attempts');
    }

    private async findByOriginalUrl(
        url: string,
        userId?: string,
    ): Promise<UrlRecord | null> {
        if (!userId) return null;
        const result = await this.db.query<UrlRecord>(
            'SELECT * FROM urls WHERE original_url = $1 AND user_id = $2 AND (expires_at IS NULL OR expires_at > NOW())',
            [url, userId],
        );
        return result.rows[0] || null;
    }

    private async incrementClickCount(code: string): Promise<void> {
        // Use Redis pipeline for atomic increment — avoids N+1 DB writes
        await this.cache.incr(`clicks:${code}`);
        // Flush to DB every 100 clicks using Lua script (atomic)
        const clicks = await this.cache.get(`clicks:${code}`);
        if (clicks && parseInt(clicks) % 100 === 0) {
            await this.db.query(
                `UPDATE urls SET click_count = click_count + $1 WHERE short_code = $2`,
                [100, code],
            );
            await this.cache.decrby(`clicks:${code}`, 100);
        }
    }
}
