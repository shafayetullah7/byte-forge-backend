import { z } from 'zod';

export const getCategoryByIdParamsSchema = z.object({
  id: z.string().uuid({ message: 'Category ID must be a valid UUID' }),
});

export const GetCategoryByIdParamsDtoSchema = getCategoryByIdParamsSchema;
export type GetCategoryByIdParamsDto = import('zod').output<
  typeof GetCategoryByIdParamsDtoSchema
>;
