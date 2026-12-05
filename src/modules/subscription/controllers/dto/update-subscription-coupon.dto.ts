import { z } from 'zod';
import { SubscriptionDurationUnitEnum } from '@/_db/drizzle/enum/subscription-duration-unit.enum';
import { subscriptionCouponDateSchema } from './create-subscription-coupon.dto';

const durationUnitSchema = z.enum([
  SubscriptionDurationUnitEnum.DAY,
  SubscriptionDurationUnitEnum.MONTH,
]);

const updateSubscriptionCouponSchema = z
  .object({
    code: z.string().trim().min(1).max(64).optional(),
    durationValue: z.coerce
      .number()
      .int()
      .positive()
      .max(2147483647)
      .optional(),
    durationUnit: durationUnitSchema.optional(),
    maxRedemptions: z.coerce
      .number()
      .int()
      .positive()
      .max(2147483647)
      .optional()
      .nullable(),
    validFrom: subscriptionCouponDateSchema,
    validUntil: subscriptionCouponDateSchema,
    isActive: z.boolean().optional(),
  })
  .refine((data) => Object.values(data).some((value) => value !== undefined), {
    message: 'At least one field must be provided',
  });

export const UpdateSubscriptionCouponDtoSchema = updateSubscriptionCouponSchema;
export type UpdateSubscriptionCouponDto = import('zod').output<
  typeof UpdateSubscriptionCouponDtoSchema
>;
