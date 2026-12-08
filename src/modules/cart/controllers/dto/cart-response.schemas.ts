import { z } from 'zod';
import type { CartItemResult } from '../../application/queries/get-cart.query.types';
import type { ValidateCartResult } from '../../application/queries/validate-cart.query.types';

export const CartItemSchema = z.object({
  id: z.string(),
  variantId: z.string(),
  quantity: z.number().int(),
  price: z.string(),
  lineTotal: z.string(),
  productName: z.string(),
  productSlug: z.string(),
  productType: z.string(),
  shopId: z.string(),
  thumbnail: z.object({ id: z.string(), url: z.string() }).nullable(),
  stockStatus: z.enum(['in_stock', 'low_stock', 'out_of_stock']),
  availableQuantity: z.number().int().nullable(),
  maxQuantity: z.number().int(),
  variantAttributes: z
    .object({
      growthStage: z.string().optional(),
      plantForm: z.string().optional(),
      variegation: z.string().optional(),
      leafDensity: z.string().optional(),
      containerType: z.string().optional(),
      containerSize: z.string().optional(),
    })
    .nullable(),
  variantTitle: z.string().optional(),
  sku: z.string().optional(),
}) satisfies z.ZodType<CartItemResult>;

export const CartCountSchema = z.object({
  itemsCount: z.number().int(),
  totalQuantity: z.number().int(),
});

export const CartSchema = CartCountSchema.extend({
  id: z.string(),
  subtotal: z.string(),
  items: z.array(CartItemSchema),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
});

export const CartValidationSchema = z.object({
  isValid: z.boolean(),
  issues: z.array(
    z.object({
      itemId: z.string(),
      variantId: z.string(),
      productName: z.string(),
      issue: z.enum([
        'variant_not_found',
        'variant_deactivated',
        'product_unavailable',
        'insufficient_stock',
      ]),
      details: z.string(),
      availableQuantity: z.number().int().optional(),
    }),
  ),
  validItemsCount: z.number().int(),
  invalidItemsCount: z.number().int(),
}) satisfies z.ZodType<ValidateCartResult>;

export const BulkUpdateCartSchema = z.object({
  updated: z.array(CartItemSchema),
  removed: z.array(z.object({ itemId: z.string(), variantId: z.string() })),
  errors: z.array(z.object({ itemId: z.string(), error: z.string() })),
});

export const BulkRemoveCartSchema = z.object({
  removedCount: z.number().int(),
  notFound: z.array(z.string()),
});

export const MergeCartSchema = z.object({
  mergedCount: z.number().int(),
  failedItems: z.array(z.object({ variantId: z.string(), reason: z.string() })),
  cart: CartSchema,
});
