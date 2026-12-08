import { z } from 'zod';
import type { PlaceOrderResult } from '../../application/commands/place-order.command.types';

export const PlaceOrderGroupSchema = z.object({
  orderGroupId: z.string(),
  orderNumbers: z.array(z.string()),
  totalAmount: z.string(),
  orders: z.array(
    z.object({
      orderId: z.string(),
      orderNumber: z.string(),
      shopId: z.string(),
      shopName: z.string(),
      total: z.string(),
      itemCount: z.number().int(),
    }),
  ),
}) satisfies z.ZodType<PlaceOrderResult>;

export const PlaceOrderResponseSchema = z.object({
  orderGroup: PlaceOrderGroupSchema,
});
