import { z } from 'zod';

export const getProductByIdParamsSchema = z.object({
  id: z.string().uuid({ message: 'Product ID must be a valid UUID' }),
});

export const GetProductByIdParamsDtoSchema = getProductByIdParamsSchema;
export type GetProductByIdParamsDto = import('zod').output<
  typeof GetProductByIdParamsDtoSchema
>;
