import type { DrizzleService } from '@/_db/drizzle/drizzle.service';
import type { DrizzleTx } from '@/libs/db/types';
import { queryVariantInventorySettings } from '@/modules/inventory/application/queries/variant-inventory-settings.query';

export const DEFAULT_LOW_STOCK_THRESHOLD = 5;
export const DEFAULT_TRACK_INVENTORY = true;

export type VariantInventorySettings = {
  trackInventory: boolean;
  lowStockThreshold: number;
};

export async function loadVariantInventorySettings(
  db: DrizzleService,
  variantIds: string[],
  tx?: DrizzleTx,
): Promise<Map<string, VariantInventorySettings>> {
  if (variantIds.length === 0) {
    return new Map();
  }

  const rows = await queryVariantInventorySettings(db, variantIds, tx);

  return new Map(
    rows.map((row) => [
      row.variantId,
      {
        trackInventory: row.trackInventory,
        lowStockThreshold: row.lowStockThreshold,
      },
    ]),
  );
}

export function resolveVariantInventorySettings(
  settingsByVariantId: Map<string, VariantInventorySettings>,
  variantId: string,
): VariantInventorySettings {
  return (
    settingsByVariantId.get(variantId) ?? {
      trackInventory: DEFAULT_TRACK_INVENTORY,
      lowStockThreshold: DEFAULT_LOW_STOCK_THRESHOLD,
    }
  );
}
