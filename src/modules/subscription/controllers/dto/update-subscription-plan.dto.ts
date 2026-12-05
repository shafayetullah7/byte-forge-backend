import { z } from 'zod';
import { subscriptionPlanPriceSchema } from './subscription-plan-price.schema';
import { SubscriptionIntervalEnum } from '@/_db/drizzle/enum/subscription-interval.enum';

const intervalSchema = z.enum([
  SubscriptionIntervalEnum.MONTH,
  SubscriptionIntervalEnum.YEAR,
]);

const updateSubscriptionPlanSchema = z
  .object({
    name: z.string().trim().min(1).max(255).optional(),
    description: z
      .string()
      .trim()
      .max(2000)
      .optional()
      .nullable()
      .or(z.literal(''))
      .transform((v) => (v === '' ? null : v)),
    interval: intervalSchema.optional(),
    priceBdt: subscriptionPlanPriceSchema.optional(),
    isActiveForNew: z.boolean().optional(),
    sortOrder: z.coerce.number().int().min(0).optional(),
  })
  .refine((data) => Object.values(data).some((value) => value !== undefined), {
    message: 'At least one field must be provided',
  });

export const UpdateSubscriptionPlanDtoSchema = updateSubscriptionPlanSchema;
export type UpdateSubscriptionPlanDto = import('zod').output<
  typeof UpdateSubscriptionPlanDtoSchema
>;
