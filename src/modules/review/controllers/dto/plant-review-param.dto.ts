import { z } from 'zod';

const plantReviewParamSchema = z.object({
  slug: z.string().trim().min(1),
});

export const PlantReviewParamDtoSchema = plantReviewParamSchema;
export type PlantReviewParamDto = import('zod').output<
  typeof PlantReviewParamDtoSchema
>;
