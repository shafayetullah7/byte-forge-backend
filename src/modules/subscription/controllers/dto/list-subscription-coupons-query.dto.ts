import { z } from 'zod';

const listSubscriptionCouponsQuerySchema = z.object({
  search: z.string().trim().optional(),
  isActive: z
    .enum(['true', 'false'])
    .optional()
    .transform((v) => (v === undefined ? undefined : v === 'true')),
});

export const ListSubscriptionCouponsQueryDtoSchema =
  listSubscriptionCouponsQuerySchema;
export type ListSubscriptionCouponsQueryDto = import('zod').output<
  typeof ListSubscriptionCouponsQueryDtoSchema
>;

export const SubscriptionCouponIdParamDtoSchema = z.object({
  id: z.string().uuid(),
});
export type SubscriptionCouponIdParamDto = import('zod').output<
  typeof SubscriptionCouponIdParamDtoSchema
>;
