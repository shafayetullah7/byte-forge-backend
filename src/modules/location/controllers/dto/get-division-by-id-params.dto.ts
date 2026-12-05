import { z } from 'zod';

export const getDivisionByIdParamsSchema = z.object({
  id: z.string().uuid({ message: 'Division ID must be a valid UUID' }),
});

export const GetDivisionByIdParamsDtoSchema = getDivisionByIdParamsSchema;
export type GetDivisionByIdParamsDto = import('zod').output<
  typeof GetDivisionByIdParamsDtoSchema
>;
