import { z } from 'zod';

export const getTagByIdParamsSchema = z.object({
  id: z.string().uuid({ message: 'Tag ID must be a valid UUID' }),
});

export const GetTagByIdParamsDtoSchema = getTagByIdParamsSchema;
export type GetTagByIdParamsDto = import('zod').output<
  typeof GetTagByIdParamsDtoSchema
>;
