import { z } from 'zod';

export const addWishlistItemSchema = z.object({
  variantId: z.string().uuid({ message: 'Invalid UUID format' }),
});

export const AddWishlistItemDtoSchema = addWishlistItemSchema;
export type AddWishlistItemDto = import('zod').output<
  typeof AddWishlistItemDtoSchema
>;
