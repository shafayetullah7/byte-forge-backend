import { z } from 'zod';

const categoryParamSchema = z.object({
  id: z.string().uuid({ message: 'Must be a valid UUID format' }),
});

export const CategoryParamDtoSchema = categoryParamSchema;
export type CategoryParamDto = import('zod').output<
  typeof CategoryParamDtoSchema
>;
