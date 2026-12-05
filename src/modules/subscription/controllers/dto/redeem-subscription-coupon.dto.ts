import { z } from 'zod';

const redeemSubscriptionCouponSchema = z.object({
  code: z.string().trim().min(1).max(64),
});

export const RedeemSubscriptionCouponDtoSchema = redeemSubscriptionCouponSchema;
export type RedeemSubscriptionCouponDto = import('zod').output<
  typeof RedeemSubscriptionCouponDtoSchema
>;
