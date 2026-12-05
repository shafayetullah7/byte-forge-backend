import { z } from 'zod';

export const RejectArticleSchema = z.object({
  reason: z.string().trim().min(10, {
    message: 'Rejection reason must be at least 10 characters',
  }),
});

export const RejectArticleDtoSchema = RejectArticleSchema;
export type RejectArticleDto = import('zod').output<
  typeof RejectArticleDtoSchema
>;
