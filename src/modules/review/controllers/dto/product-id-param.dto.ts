import { z } from 'zod';

const productIdParamSchema = z.object({
  productId: z.string().uuid(),
});

export const ProductIdParamDtoSchema = productIdParamSchema;
export type ProductIdParamDto = import('zod').output<
  typeof ProductIdParamDtoSchema
>;
