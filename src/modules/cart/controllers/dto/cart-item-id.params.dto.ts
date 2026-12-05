import { z } from 'zod';

export const UUIDSchema = z.string().uuid({ message: 'Invalid UUID format' });

export const CartItemIdParamsSchema = z.object({
  itemId: UUIDSchema,
});

export const CartItemIdParamsDtoSchema = CartItemIdParamsSchema;
export type CartItemIdParamsDto = import('zod').output<
  typeof CartItemIdParamsDtoSchema
>;
