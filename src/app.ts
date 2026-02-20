import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import morgan from 'morgan';
import rateLimit from 'express-rate-limit';
import { Pool } from 'pg';
import Redis from 'ioredis';
import { UrlService } from './services/url.service';
import { UrlController } from './controllers/url.controller';
import { logger } from './config/logger';

export function createApp(db: Pool, cache: Redis) {
    const app = express();

    // ── Security ────────────────────────────────────────────────────────────────
    app.use(helmet());
    app.use(cors({ origin: process.env.ALLOWED_ORIGINS?.split(',') || '*' }));

    // ── Rate Limiting ───────────────────────────────────────────────────────────
    // Global: 100 req/15min per IP
    app.use(
        rateLimit({
            windowMs: 15 * 60 * 1000,
            max: 100,
            standardHeaders: true,
            legacyHeaders: false,
            message: { success: false, message: 'Too many requests, slow down!' },
        }),
    );

    // Strict limit for URL creation: 10/min per IP
    const createLimiter = rateLimit({
        windowMs: 60 * 1000,
        max: 10,
        message: { success: false, message: 'Too many URL creations, try again in 1 minute' },
    });

    // ── Parsing ─────────────────────────────────────────────────────────────────
    app.use(express.json({ limit: '10kb' }));
    app.use(morgan('combined', { stream: { write: msg => logger.info(msg.trim()) } }));

    // ── Dependency Injection ────────────────────────────────────────────────────
    const urlService = new UrlService(db, cache);
    const urlController = new UrlController(urlService);

    // ── Routes ───────────────────────────────────────────────────────────────────
    app.get('/health', (_, res) => res.json({ status: 'ok', timestamp: new Date().toISOString() }));

    // Short URL creation
    app.post('/api/urls', createLimiter, urlController.create);

    // Analytics
    app.get('/api/urls/:code/analytics', urlController.analytics);

    // Delete
    app.delete('/api/urls/:code', urlController.delete);

    // Redirect — keep this LAST (catch-all short code)
    app.get('/:code', urlController.redirect);

    // ── Error Handler ────────────────────────────────────────────────────────────
    app.use((err: Error, req: express.Request, res: express.Response, _next: express.NextFunction) => {
        logger.error(`Unhandled error: ${err.message}`, { stack: err.stack });
        res.status(500).json({ success: false, message: 'Internal server error' });
    });

    return app;
}
