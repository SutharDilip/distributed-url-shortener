import 'dotenv/config';
import { Pool } from 'pg';
import Redis from 'ioredis';
import { createApp } from './app';
import { logger } from './config/logger';
import { runMigrations } from './config/db';

const PORT = process.env.PORT || 3000;

async function bootstrap() {
    // PostgreSQL connection pool
    const db = new Pool({
        host: process.env.DB_HOST || 'localhost',
        port: Number(process.env.DB_PORT) || 5432,
        database: process.env.DB_NAME || 'urlshortener',
        user: process.env.DB_USER || 'postgres',
        password: process.env.DB_PASSWORD || 'postgres',
        max: 20,           // max pool connections
        idleTimeoutMillis: 30000,
        connectionTimeoutMillis: 2000,
    });

    // Redis client
    const cache = new Redis({
        host: process.env.REDIS_HOST || 'localhost',
        port: Number(process.env.REDIS_PORT) || 6379,
        password: process.env.REDIS_PASSWORD,
        maxRetriesPerRequest: 3,
        lazyConnect: true,
    });

    // Connect and run DB migrations
    await cache.connect();
    await runMigrations(db);

    const app = createApp(db, cache);

    const server = app.listen(PORT, () => {
        logger.info(`🚀 URL Shortener running on port ${PORT}`);
        logger.info(`📊 Health check: http://localhost:${PORT}/health`);
    });

    // Graceful shutdown
    const shutdown = async (signal: string) => {
        logger.info(`${signal} received — shutting down gracefully`);
        server.close(async () => {
            await cache.quit();
            await db.end();
            logger.info('Server closed cleanly');
            process.exit(0);
        });
    };

    process.on('SIGTERM', () => shutdown('SIGTERM'));
    process.on('SIGINT', () => shutdown('SIGINT'));
}

bootstrap().catch(err => {
    console.error('Failed to start:', err);
    process.exit(1);
});
