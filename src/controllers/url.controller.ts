import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import { UrlService } from '../services/url.service';
import { logger } from '../config/logger';

const CreateUrlSchema = z.object({
    originalUrl: z.string().url('Must be a valid URL'),
    customCode: z.string().min(4).max(20).optional(),
    expiresInDays: z.number().int().min(1).max(365).optional(),
});

export class UrlController {
    constructor(private readonly urlService: UrlService) { }

    /**
     * POST /api/urls
     * Create a new short URL
     */
    create = async (req: Request, res: Response, next: NextFunction) => {
        try {
            const body = CreateUrlSchema.parse(req.body);
            const userId = req.headers['x-user-id'] as string | undefined;

            const result = await this.urlService.createShortUrl(body.originalUrl, {
                customCode: body.customCode,
                expiresInDays: body.expiresInDays,
                userId,
            });

            res.status(201).json({
                success: true,
                data: result,
            });
        } catch (err) {
            if (err instanceof z.ZodError) {
                return res.status(400).json({ success: false, errors: err.errors });
            }
            next(err);
        }
    };

    /**
     * GET /:code
     * Redirect to original URL — the hot path, must be < 5ms
     */
    redirect = async (req: Request, res: Response, next: NextFunction) => {
        try {
            const { code } = req.params;
            const originalUrl = await this.urlService.resolveUrl(code);

            if (!originalUrl) {
                return res.status(404).json({ success: false, message: 'Short URL not found or expired' });
            }

            // 301 = permanent (browser caches it — good for SEO, bad for analytics)
            // 302 = temporary (no browser cache — every visit hits our server = accurate analytics)
            res.redirect(302, originalUrl);
        } catch (err) {
            next(err);
        }
    };

    /**
     * GET /api/urls/:code/analytics
     * Get click analytics for a short URL
     */
    analytics = async (req: Request, res: Response, next: NextFunction) => {
        try {
            const { code } = req.params;
            const record = await this.urlService.getAnalytics(code);

            if (!record) {
                return res.status(404).json({ success: false, message: 'URL not found' });
            }

            res.json({
                success: true,
                data: {
                    shortCode: record.short_code,
                    originalUrl: record.original_url,
                    clickCount: record.click_count,
                    createdAt: record.created_at,
                    expiresAt: record.expires_at,
                },
            });
        } catch (err) {
            next(err);
        }
    };

    /**
     * DELETE /api/urls/:code
     * Delete a short URL (user must own it)
     */
    delete = async (req: Request, res: Response, next: NextFunction) => {
        try {
            const { code } = req.params;
            const userId = req.headers['x-user-id'] as string;

            if (!userId) {
                return res.status(401).json({ success: false, message: 'x-user-id header required' });
            }

            const deleted = await this.urlService.deleteUrl(code, userId);

            if (!deleted) {
                return res.status(404).json({ success: false, message: 'URL not found or not owned by you' });
            }

            res.json({ success: true, message: 'URL deleted' });
        } catch (err) {
            next(err);
        }
    };
}
