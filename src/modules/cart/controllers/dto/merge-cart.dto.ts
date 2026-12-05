import { z } from 'zod';
import { MAX_CART_ITEM_QUANTITY } from '@/libs/cart/quantity.util';
import { UUIDSchema } from './cart-item-id.params.dto';

export const MergeCartItemSchema = z.object({
  variantId: UUIDSchema,
  quantity: z
    .number()
    .int('Quantity must be a whole number')
    .min(1, 'Quantity must be at least 1')
    .max(MAX_CART_ITEM_QUANTITY, 'Quantity cannot exceed 999'),
});

export const MergeCartSchema = z.object({
  guestItems: z
    .array(MergeCartItemSchema)
    .min(1, 'At least one guest item is required')
    .max(50, 'Cannot merge more than 50 items'),
});

export const MergeCartDtoSchema = MergeCartSchema;
export type MergeCartDto = import('zod').output<typeof MergeCartDtoSchema>;
