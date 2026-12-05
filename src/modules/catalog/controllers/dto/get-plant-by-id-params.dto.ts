import { z } from 'zod';

export const getPlantByIdParamsSchema = z.object({
  id: z.uuid({ message: 'Plant ID must be a valid UUID' }),
});

export const GetPlantByIdParamsDtoSchema = getPlantByIdParamsSchema;
export type GetPlantByIdParamsDto = import('zod').output<
  typeof GetPlantByIdParamsDtoSchema
>;
