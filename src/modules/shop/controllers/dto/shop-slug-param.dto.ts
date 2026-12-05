import { z } from 'zod';

export const shopSlugParamSchema = z.object({
  slug: z
    .string({ error: 'message.validation.required' })
    .trim()
    .min(1, { message: 'message.validation.notEmpty' })
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, {
      message: 'message.validation.invalidName',
    }),
});

export const ShopSlugParamDtoSchema = shopSlugParamSchema;
export type ShopSlugParamDto = import('zod').output<
  typeof ShopSlugParamDtoSchema
>;
