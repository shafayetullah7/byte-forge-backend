import { z } from 'zod';

const removeReviewSchema = z.object({
  reason: z.string().trim().min(3).max(2000),
});

export const RemoveReviewDtoSchema = removeReviewSchema;
export type RemoveReviewDto = import('zod').output<
  typeof RemoveReviewDtoSchema
>;
