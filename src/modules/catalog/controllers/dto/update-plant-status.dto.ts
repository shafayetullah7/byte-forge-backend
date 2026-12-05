import { z } from 'zod';
import { ProductStatusEnum } from '@/_db/drizzle/enum';

export const updatePlantStatusSchema = z.object({
  status: z.enum(Object.keys(ProductStatusEnum) as [string, ...string[]], {
    message: 'Invalid status value',
  }),
});

export const UpdatePlantStatusDtoSchema = updatePlantStatusSchema;
export type UpdatePlantStatusDto = import('zod').output<
  typeof UpdatePlantStatusDtoSchema
>;
