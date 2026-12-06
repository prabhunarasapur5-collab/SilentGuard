import cors from 'cors';
import type { RequestHandler } from 'express';
import { AppError } from './errorHandler';

export function createCorsMiddleware(allowedOrigins: string[]): RequestHandler {
  const originSet = new Set(allowedOrigins);

  return cors({
    origin(requestOrigin, callback) {
      if (!requestOrigin) {
        callback(null, true);
        return;
      }

      if (originSet.has(requestOrigin)) {
        callback(null, true);
        return;
      }

      callback(
        new AppError(
          403,
          'CORS_ORIGIN_DENIED',
          'Origin is not allowed by CORS policy.',
        ),
      );
    },
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization'],
    credentials: false,
    maxAge: 600,
  });
}
