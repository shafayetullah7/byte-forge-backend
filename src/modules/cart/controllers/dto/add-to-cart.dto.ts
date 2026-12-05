import { z } from 'zod';
import { MAX_CART_ITEM_QUANTITY } from '@/libs/cart/quantity.util';
import { UUIDSchema } from '@/libs/schemas/uuid.schema';

export { UUIDSchema };

export const AddToCartSchema = z.object({
  variantId: UUIDSchema,
  quantity: z
    .number()
    .int('Quantity must be a whole number')
    .min(1, 'Quantity must be at least 1')
    .max(MAX_CART_ITEM_QUANTITY, 'Quantity cannot exceed 999'),
});

export const AddToCartDtoSchema = AddToCartSchema;
export type AddToCartDto = import('zod').output<typeof AddToCartDtoSchema>;
