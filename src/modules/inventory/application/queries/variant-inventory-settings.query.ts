import type { DrizzleService } from '@/_db/drizzle/drizzle.service';
import type { DrizzleTx } from '@/libs/db/types';
import { readVariantInventorySettings } from '../../repositories/variant-inventory-settings.read';

/** Inventory-owned batch read, preserving the caller's executor. */
export function queryVariantInventorySettings(
  db: DrizzleService,
  variantIds: string[],
  tx?: DrizzleTx,
) {
  return readVariantInventorySettings(db, variantIds, tx);
}
