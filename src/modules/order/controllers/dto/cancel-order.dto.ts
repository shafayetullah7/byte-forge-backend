import { z } from 'zod';

export const CancelSellerOrderSchema = z.object({
  reason: z.string().min(1).max(1000),
  expectedUpdatedAt: z.string().datetime().optional(),
});

export const CancelSellerOrderDtoSchema = CancelSellerOrderSchema;
export type CancelSellerOrderDto = import('zod').output<
  typeof CancelSellerOrderDtoSchema
>;

export const CancelBuyerOrderDtoSchema = z
  .object({ reason: z.string().max(1000).optional() })
  .default({});
export type CancelBuyerOrderDto = import('zod').output<
  typeof CancelBuyerOrderDtoSchema
>;
