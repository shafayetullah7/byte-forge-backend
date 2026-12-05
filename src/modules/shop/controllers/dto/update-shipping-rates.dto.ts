import { z } from 'zod';
import { isShippingCost } from '../../application/utils/shipping-rate-validation';

export const bulkShippingRateItemSchema = z.object({
  districtId: z.string().uuid({ message: 'message.validation.invalidUuid' }),
  cost: z
    .union([z.string(), z.number()])
    .transform((val) => String(val))
    .refine(
      isShippingCost,
      { message: 'message.validation.invalidShippingCost' },
    ),
  costPerKg: z
    .union([z.string(), z.number()])
    .optional()
    .transform((val) => (val !== undefined ? String(val) : '0'))
    .refine(
      isShippingCost,
      { message: 'message.validation.invalidShippingCostPerKg' },
    ),
});

export const bulkUpdateShippingRatesSchema = z.object({
  rates: z.array(bulkShippingRateItemSchema).min(1, {
    message: 'message.validation.atLeastOneRate',
  }),
});

export const BulkUpdateShippingRatesDtoSchema = bulkUpdateShippingRatesSchema;
export type BulkUpdateShippingRatesDto = import('zod').output<
  typeof BulkUpdateShippingRatesDtoSchema
>;
