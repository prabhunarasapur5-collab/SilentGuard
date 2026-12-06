import rateLimit from 'express-rate-limit';
import type { Request, RequestHandler } from 'express';
import type { EnvConfig } from '../config/env';

const SCAN_POLLING_PATH_REGEX = /^\/api\/v1\/scans\/[^/]+\/?$/;

export function shouldSkipRateLimit(req: Request): boolean {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    return false;
  }

  if (req.path === '/health' || req.path === '/health/') {
    return true;
  }

  return SCAN_POLLING_PATH_REGEX.test(req.path);
}

export function createRateLimitMiddleware(env: EnvConfig): RequestHandler {
  return rateLimit({
    windowMs: env.rateLimitWindowMs,
    limit: env.rateLimitMaxRequests,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    skip: shouldSkipRateLimit,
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
