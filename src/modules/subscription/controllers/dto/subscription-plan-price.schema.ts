import { z } from 'zod';
import { formatMoney, parseMoney } from '@/libs/cart/money.util';

export const subscriptionPlanPriceSchema = z
  .union([z.string().trim(), z.number().nonnegative()])
  .transform(String)
  .refine(
    (value) => {
      try {
        return parseMoney(value) <= 999999999999n;
      } catch {
        return false;
      }
    },
    { message: 'Invalid subscription price' },
  )
  .transform((value) => formatMoney(parseMoney(value)));
