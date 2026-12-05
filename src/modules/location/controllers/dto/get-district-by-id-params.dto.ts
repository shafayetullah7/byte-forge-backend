import { z } from 'zod';

export const getDistrictByIdParamsSchema = z.object({
  id: z.string().uuid({ message: 'District ID must be a valid UUID' }),
});

export const GetDistrictByIdParamsDtoSchema = getDistrictByIdParamsSchema;
export type GetDistrictByIdParamsDto = import('zod').output<
  typeof GetDistrictByIdParamsDtoSchema
>;
