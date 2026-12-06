import { z } from 'zod';

export const createProjectSchema = z.object({
  name: z
    .string({ required_error: 'Project name is required' })
    .trim()
    .min(1, 'Project name must be at least 1 character')
    .max(80, 'Project name must be at most 80 characters'),
  url: z
    .string({ required_error: 'URL is required' })
    .trim()
    .min(1, 'URL is required')
    .max(2048, 'URL must be at most 2048 characters'),
});

export const paginationQuerySchema = z.object({
  limit: z.coerce
    .number()
    .int('limit must be an integer')
    .min(1, 'limit must be at least 1')
    .max(100, 'limit must be at most 100')
    .default(20),
  offset: z.coerce
    .number()
    .int('offset must be an integer')
    .min(0, 'offset must be at least 0')
    .default(0),
});

export type CreateProjectInput = z.infer<typeof createProjectSchema>;
export type PaginationQuery = z.infer<typeof paginationQuerySchema>;
