import { z } from 'zod';

export const getInventoryParamsSchema = z.object({
  id: z.string().uuid({ message: 'message.validation.invalidUuid' }),
});

export const GetInventoryParamsDtoSchema = getInventoryParamsSchema;
export type GetInventoryParamsDto = import('zod').output<
  typeof GetInventoryParamsDtoSchema
>;
