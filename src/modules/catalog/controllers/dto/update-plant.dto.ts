import { z } from 'zod';
import { createPlantSchema, productVariantSchema } from './create-plant.dto';
import { UUIDSchema } from '@/libs/schemas/uuid.schema';

export const updateVariantSchema = productVariantSchema
  .extend({
    id: UUIDSchema.optional(),
  })
  .omit({
    inventoryCount: true,
    trackInventory: true,
    lowStockThreshold: true,
  });

export const updatePlantSchema = createPlantSchema.extend({
  status: createPlantSchema.shape.status.unwrap().optional(),
  thumbnailId: UUIDSchema.optional(),
  variants: z
    .array(updateVariantSchema)
    .min(1, 'At least one variant is required')
    .max(50, 'Maximum 50 variants allowed per product')
    .refine(
      (data) => data.filter((v) => v.isBase).length === 1,
      'Exactly one variant must be marked as base (isBase: true)',
    )
    .refine((variants) => {
      const ids = variants.flatMap((variant) =>
        variant.id ? [variant.id.toLowerCase()] : [],
      );
      return new Set(ids).size === ids.length;
    }, 'Duplicate variant IDs are not allowed'),
});

export type UpdatePlantDtoType = z.infer<typeof updatePlantSchema>;
export type UpdateVariantDtoType = z.infer<typeof updateVariantSchema>;

export const UpdatePlantDtoSchema = updatePlantSchema;
export type UpdatePlantDto = UpdatePlantDtoType;

const STOCK_FIELD_KEYS = [
  'inventoryCount',
  'trackInventory',
  'lowStockThreshold',
] as const;

/** Reject catalog PATCH bodies that include stock fields on variants. */
export function assertNoStockFieldsOnUpdate(body: unknown): void {
  if (!body || typeof body !== 'object') return;
  const variants = (body as { variants?: unknown }).variants;
  if (!Array.isArray(variants)) return;

  for (let i = 0; i < variants.length; i++) {
    const variant = variants[i] as Record<string, unknown>;
    if (!variant || typeof variant !== 'object') continue;
    for (const key of STOCK_FIELD_KEYS) {
      if (key in variant) {
        throw new Error(`STOCK_FIELD:${key}:variants.${i}.${key}`);
      }
    }
  }
}

export function isStatusOnlyPlantUpdate(body: unknown): boolean {
  if (!body || typeof body !== 'object' || Array.isArray(body)) return false;
  const keys = Object.keys(body);
  return keys.length === 1 && keys[0] === 'status';
}
