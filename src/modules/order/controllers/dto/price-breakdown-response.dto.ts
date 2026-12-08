import { z } from 'zod';
import type { PriceBreakdownResult } from '../../application/queries/calculate-price-breakdown.query';

const PriceBreakdownItemSchema = z.object({
  id: z.string(),
  variantId: z.string(),
  quantity: z.number().int(),
  price: z.string(),
  lineTotal: z.string(),
  productName: z.string(),
  productSlug: z.string(),
  shopId: z.string(),
  shopName: z.string(),
  thumbnail: z.object({ id: z.string(), url: z.string() }).nullable(),
  stockStatus: z.enum(['in_stock', 'low_stock', 'out_of_stock']),
  availableQuantity: z.number().int().nullable(),
  variantTitle: z.string().optional(),
  sku: z.string().optional(),
});

export const PriceBreakdownSchema = z.object({
  subtotal: z.string(),
  shipping: z.string(),
  tax: z.string(),
  total: z.string(),
  shopBreakdowns: z.array(
    z.object({
      shopId: z.string(),
      shopName: z.string(),
      items: z.array(PriceBreakdownItemSchema),
      itemsSubtotal: z.string(),
      shippingCost: z.string(),
    }),
  ),
}) satisfies z.ZodType<PriceBreakdownResult>;

export const PriceBreakdownResponseSchema = z.object({
  breakdown: PriceBreakdownSchema,
});
