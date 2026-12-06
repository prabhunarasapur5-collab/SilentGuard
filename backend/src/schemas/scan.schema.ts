import { z } from 'zod';

export const startScanSchema = z.object({
  options: z
    .object({
      maxPages: z.coerce
        .number()
        .int('maxPages must be an integer')
        .min(1, 'maxPages must be at least 1')
        .optional(),
      checkInternalLinks: z.boolean().optional(),
      captureScreenshots: z.boolean().optional(),
    })
    .optional(),
});

export type StartScanBody = z.infer<typeof startScanSchema>;

export interface NormalizedScanOptions {
  maxPages: number;
  checkInternalLinks: boolean;
  captureScreenshots: boolean;
}

export const SERVER_MAX_PAGES_CAP = 10;

export function normalizeScanOptions(
  body: StartScanBody,
  defaultMaxPages: number,
  envMaxPagesLimit: number,
): NormalizedScanOptions {
  const effectiveHardCap = Math.max(1, Math.min(envMaxPagesLimit, SERVER_MAX_PAGES_CAP));
  const requestedMaxPages = body.options?.maxPages ?? defaultMaxPages;

  return {
    maxPages: Math.min(Math.max(1, requestedMaxPages), effectiveHardCap),
    checkInternalLinks: body.options?.checkInternalLinks ?? true,
    // MVP v1 does not persist/serve screenshot artifacts yet; cap safely to false.
    captureScreenshots: false,
  };
}

export const listIssuesQuerySchema = z.object({
  severity: z
    .enum(['critical', 'high', 'medium', 'low', 'info'])
    .optional(),
  status: z.enum(['new', 'persistent', 'resolved']).optional(),
  limit: z.coerce
    .number()
    .int('limit must be an integer')
    .min(1, 'limit must be at least 1')
    .max(100, 'limit must be at most 100')
    .default(50),
  offset: z.coerce
    .number()
    .int('offset must be an integer')
    .min(0, 'offset must be at least 0')
    .default(0),
});

export const compareScansQuerySchema = z.object({
  against: z
    .string({ required_error: 'against query parameter is required' })
    .trim()
    .min(1, 'against query parameter is required'),
});

export type ListIssuesQuery = z.infer<typeof listIssuesQuerySchema>;
export type CompareScansQuery = z.infer<typeof compareScansQuerySchema>;
