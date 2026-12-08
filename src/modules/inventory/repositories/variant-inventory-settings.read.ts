import { inArray } from 'drizzle-orm';
import type { DrizzleService } from '@/_db/drizzle/drizzle.service';
import type { DrizzleTx } from '@/libs/db/types';
import { inventoryTable } from '@/_db/drizzle/schema';

export async function readVariantInventorySettings(
  db: DrizzleService,
  variantIds: string[],
  tx?: DrizzleTx,
) {
  if (variantIds.length === 0) return [];
  return db
    .getExecutor(tx)
    .select({
      variantId: inventoryTable.variantId,
      trackInventory: inventoryTable.trackInventory,
      lowStockThreshold: inventoryTable.lowStockThreshold,
    })
    .from(inventoryTable)
    .where(inArray(inventoryTable.variantId, variantIds))
    .execute();
}
