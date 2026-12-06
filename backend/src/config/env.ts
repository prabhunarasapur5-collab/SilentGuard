import path from 'node:path';
import dotenv from 'dotenv';
import { z } from 'zod';

const byteSizeRegex = /^\d+(b|kb|mb)$/i;

function parseCorsOrigins(raw: string): string[] {
  const entries = raw
    .split(',')
    .map((item) => item.trim())
    .filter((item) => item.length > 0);

  if (entries.length === 0) {
    throw new Error('CORS_ORIGIN must contain at least one valid origin');
  }

  return entries.map((entry) => {
    let parsed: URL;
    try {
      parsed = new URL(entry);
    } catch {
      throw new Error(`Invalid CORS_ORIGIN entry: "${entry}"`);
    }

    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      throw new Error(`CORS_ORIGIN must use http or https: "${entry}"`);
    }

    return parsed.origin;
  });
}

export const envSchema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    PORT: z.coerce.number().int().min(1).max(65535).default(4000),
    HOST: z.string().trim().min(1).default('127.0.0.1'),
    CORS_ORIGIN: z.string().default('http://localhost:5173,http://localhost:3000'),
    DATABASE_PATH: z.string().trim().min(1).default('./data/silentguard.db'),
    JSON_BODY_LIMIT: z
      .string()
      .trim()
      .regex(byteSizeRegex, 'JSON_BODY_LIMIT must be a size like 100kb or 1mb')
      .default('100kb'),
    RATE_LIMIT_WINDOW_MS: z.coerce.number().int().positive().default(60000),
    RATE_LIMIT_MAX_REQUESTS: z.coerce.number().int().positive().default(120),
    SCAN_MAX_PAGES_DEFAULT: z.coerce.number().int().positive().default(8),
    SCAN_MAX_PAGES_LIMIT: z.coerce.number().int().positive().default(20),
    SCAN_MAX_DEPTH: z.coerce.number().int().positive().default(3),
    SCAN_PAGE_TIMEOUT_MS: z.coerce.number().int().positive().default(20000),
    SCAN_TOTAL_TIMEOUT_MS: z.coerce.number().int().positive().default(120000),
    GEMINI_API_KEY: z.string().optional().default(''),
    GEMINI_MODEL: z.string().trim().min(1).default('gemini-2.5-flash'),
  })
  .superRefine((data, ctx) => {
    try {
      parseCorsOrigins(data.CORS_ORIGIN);
    } catch (err) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['CORS_ORIGIN'],
        message: err instanceof Error ? err.message : 'Invalid CORS_ORIGIN value',
      });
    }

    if (data.SCAN_MAX_PAGES_DEFAULT > data.SCAN_MAX_PAGES_LIMIT) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['SCAN_MAX_PAGES_DEFAULT'],
        message: 'SCAN_MAX_PAGES_DEFAULT cannot exceed SCAN_MAX_PAGES_LIMIT',
      });
    }
  });

export interface EnvConfig {
  nodeEnv: 'development' | 'test' | 'production';
  port: number;
  host: string;
  corsOrigins: string[];
  databasePath: string;
  jsonBodyLimit: string;
  rateLimitWindowMs: number;
  rateLimitMaxRequests: number;
  scanMaxPagesDefault: number;
  scanMaxPagesLimit: number;
  scanMaxDepth: number;
  scanPageTimeoutMs: number;
  scanTotalTimeoutMs: number;
  geminiApiKey: string;
  geminiModel: string;
}

export function parseEnv(rawEnv: Record<string, string | undefined>): EnvConfig {
  const parsed = envSchema.parse(rawEnv);

  return {
    nodeEnv: parsed.NODE_ENV,
    port: parsed.PORT,
    host: parsed.HOST,
    corsOrigins: parseCorsOrigins(parsed.CORS_ORIGIN),
    databasePath: parsed.DATABASE_PATH,
    jsonBodyLimit: parsed.JSON_BODY_LIMIT,
    rateLimitWindowMs: parsed.RATE_LIMIT_WINDOW_MS,
    rateLimitMaxRequests: parsed.RATE_LIMIT_MAX_REQUESTS,
    scanMaxPagesDefault: parsed.SCAN_MAX_PAGES_DEFAULT,
    scanMaxPagesLimit: parsed.SCAN_MAX_PAGES_LIMIT,
    scanMaxDepth: parsed.SCAN_MAX_DEPTH,
    scanPageTimeoutMs: parsed.SCAN_PAGE_TIMEOUT_MS,
    scanTotalTimeoutMs: parsed.SCAN_TOTAL_TIMEOUT_MS,
    geminiApiKey: parsed.GEMINI_API_KEY,
    geminiModel: parsed.GEMINI_MODEL,
  };
}

let dotenvLoaded = false;

export function loadEnv(envFilePath?: string): EnvConfig {
  if (!dotenvLoaded) {
    dotenv.config(
      envFilePath ? { path: path.resolve(envFilePath) } : undefined,
    );
    dotenvLoaded = true;
  }

  return parseEnv(process.env);
}
