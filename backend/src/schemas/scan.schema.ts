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
