import { z } from 'zod';

const controlCharsRegex = /[\x00-\x1F\x7F]/;

const checkInputSchema = z
  .object({
    type: z.enum(['text_present', 'element_visible']),
    name: z
      .string({ required_error: 'Check name is required' })
      .trim()
      .min(1, 'Check name must be at least 1 character')
      .max(120, 'Check name must be at most 120 characters')
      .refine((val) => !val.includes('\0'), 'Check name contains invalid characters'),
    pageUrl: z
      .string({ required_error: 'pageUrl is required' })
      .trim()
      .min(1, 'pageUrl is required')
      .max(2048, 'pageUrl must be at most 2048 characters'),
    selector: z
      .string()
      .nullable()
      .optional(),
    expectedText: z.string().optional(),
    severity: z
      .enum(['critical', 'high', 'medium', 'low', 'info'])
      .default('medium'),
    enabled: z.boolean().default(true),
  })
  .superRefine((check, ctx) => {
    const rawSelector = check.selector;
    const hasSelector = rawSelector !== undefined && rawSelector !== null;

    if (hasSelector) {
      if (controlCharsRegex.test(rawSelector)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['selector'],
          message: 'Selector contains invalid control characters',
        });
      } else {
        const trimmedSelector = rawSelector.trim();
        if (trimmedSelector.length === 0 || trimmedSelector.length > 500) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['selector'],
            message: 'Selector must be between 1 and 500 characters when provided',
          });
        }
      }
    }

    if (check.type === 'element_visible') {
      if (!hasSelector || rawSelector.trim().length === 0) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['selector'],
          message: 'selector is required for element_visible checks',
        });
      }

      if (check.expectedText !== undefined) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['expectedText'],
          message: 'expectedText must be omitted for element_visible checks',
        });
      }
    }

    if (check.type === 'text_present') {
      if (
        check.expectedText === undefined ||
        check.expectedText.includes('\0') ||
        check.expectedText.trim().length === 0 ||
        check.expectedText.length > 500
      ) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['expectedText'],
          message: 'expectedText must be a non-empty string (1–500 characters) for text_present checks',
        });
      }
    }
  });

export const putChecksSchema = z.object({
  checks: z
    .array(checkInputSchema, { required_error: 'checks array is required' })
    .max(20, 'A project can have at most 20 checks'),
});

export type PutChecksInput = z.infer<typeof putChecksSchema>;
