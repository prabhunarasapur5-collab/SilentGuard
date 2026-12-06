import type { NextFunction, Request, Response } from 'express';
import { ZodError } from 'zod';

export interface ErrorDetail {
  field?: string;
  issue: string;
}

export interface ApiErrorResponse {
  error: {
    code: string;
    message: string;
    details: ErrorDetail[];
    requestId: string;
  };
}

export class AppError extends Error {
  public readonly statusCode: number;
  public readonly code: string;
  public readonly details: ErrorDetail[];

  constructor(
    statusCode: number,
    code: string,
    message: string,
    details: ErrorDetail[] = [],
  ) {
    super(message);
    this.name = 'AppError';
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
  }
}

function sendErrorResponse(
  req: Request,
  res: Response,
  statusCode: number,
  code: string,
  message: string,
  details: ErrorDetail[] = [],
): void {
  const payload: ApiErrorResponse = {
    error: {
      code,
      message,
      details,
      requestId: req.requestId ?? 'req_unknown',
    },
  };

  res.status(statusCode).json(payload);
}

export function notFoundHandler(req: Request, res: Response): void {
  sendErrorResponse(
    req,
    res,
    404,
    'NOT_FOUND',
    `Route ${req.method} ${req.path} was not found.`,
  );
}

interface ExpressBodyParserError extends Error {
  type?: string;
  status?: number;
  statusCode?: number;
}

export function errorHandler(
  err: unknown,
  req: Request,
  res: Response,
  _next: NextFunction,
): void {
  if (res.headersSent) {
    return;
  }

  if (err instanceof AppError) {
    sendErrorResponse(req, res, err.statusCode, err.code, err.message, err.details);
    return;
  }

  if (err instanceof ZodError) {
    const details: ErrorDetail[] = err.issues.map((issue) => ({
      field: issue.path.length > 0 ? issue.path.join('.') : undefined,
      issue: issue.message,
    }));

    sendErrorResponse(
      req,
      res,
      400,
      'VALIDATION_ERROR',
      'Request validation failed.',
      details,
    );
    return;
  }

  const parserErr = err as ExpressBodyParserError;
  if (
    parserErr &&
    typeof parserErr === 'object' &&
    (parserErr.type === 'entity.too.large' || parserErr.status === 413 || parserErr.statusCode === 413)
  ) {
    sendErrorResponse(
      req,
      res,
      413,
      'PAYLOAD_TOO_LARGE',
      'Request body exceeds the maximum allowed size.',
    );
    return;
  }

  if (
    err instanceof SyntaxError &&
    'status' in err &&
    (err as ExpressBodyParserError).status === 400
  ) {
    sendErrorResponse(
      req,
      res,
      400,
      'INVALID_JSON',
      'Request body contains malformed JSON.',
    );
    return;
  }

  // Log unexpected server errors server-side without exposing internals to clients.
  console.error(`[${req.requestId ?? 'req_unknown'}] Unhandled error:`, err);

  sendErrorResponse(
    req,
    res,
    500,
    'INTERNAL_ERROR',
    'An unexpected server error occurred.',
  );
}
