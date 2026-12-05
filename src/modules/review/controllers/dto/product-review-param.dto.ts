import { z } from 'zod';

const productReviewParamSchema = z.object({
  productId: z.string().uuid(),
});

export const ProductReviewParamDtoSchema = productReviewParamSchema;
export type ProductReviewParamDto = import('zod').output<
  typeof ProductReviewParamDtoSchema
>;
