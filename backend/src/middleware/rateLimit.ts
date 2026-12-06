import rateLimit from 'express-rate-limit';
import type { RequestHandler } from 'express';
import type { EnvConfig } from '../config/env';

export function createRateLimitMiddleware(env: EnvConfig): RequestHandler {
  return rateLimit({
    windowMs: env.rateLimitWindowMs,
    limit: env.rateLimitMaxRequests,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    skip: (req) => req.path === '/health',
    handler: (req, res) => {
      res.status(429).json({
        error: {
          code: 'RATE_LIMIT_EXCEEDED',
          message: 'Too many requests. Please try again later.',
          details: [],
          requestId: req.requestId ?? 'req_unknown',
        },
      });
    },
  });
}
