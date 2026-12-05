import { z } from 'zod';

/** Matches `shopSlugParamSchema` / `PublicShopSlugDto` in ShopModule for route parity. */
export const publicShopSlugSchema = z.object({
  slug: z
    .string({ error: 'message.validation.required' })
    .trim()
    .min(1, { message: 'message.validation.notEmpty' })
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, {
      message: 'message.validation.invalidName',
    }),
});

export const PublicShopSlugDtoSchema = publicShopSlugSchema;
export type PublicShopSlugDto = import('zod').output<
  typeof PublicShopSlugDtoSchema
>;
