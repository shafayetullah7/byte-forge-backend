import { z } from 'zod';
import { MAX_CART_ITEM_QUANTITY } from '@/libs/cart/quantity.util';

export const UpdateCartItemSchema = z.object({
  quantity: z
    .number()
    .int('Quantity must be a whole number')
    .min(1, 'Quantity must be at least 1')
    .max(MAX_CART_ITEM_QUANTITY, 'Quantity cannot exceed 999'),
});

export const UpdateCartItemDtoSchema = UpdateCartItemSchema;
export type UpdateCartItemDto = import('zod').output<
  typeof UpdateCartItemDtoSchema
>;
