import { z } from 'zod';

const reviewIdParamSchema = z.object({
  reviewId: z.string().uuid(),
});

export const ReviewIdParamDtoSchema = reviewIdParamSchema;
export type ReviewIdParamDto = import('zod').output<
  typeof ReviewIdParamDtoSchema
>;
