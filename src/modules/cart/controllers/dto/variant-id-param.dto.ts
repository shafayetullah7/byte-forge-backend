import { z } from 'zod';

export const variantIdParamSchema = z.object({
  variantId: z.string().uuid({ message: 'Invalid UUID format' }),
});

export const VariantIdParamDtoSchema = variantIdParamSchema;
export type VariantIdParamDto = import('zod').output<
  typeof VariantIdParamDtoSchema
>;
