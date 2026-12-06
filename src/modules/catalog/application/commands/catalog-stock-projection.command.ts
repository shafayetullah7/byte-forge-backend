import { Injectable } from '@nestjs/common';
import { DrizzleService } from '@/_db/drizzle/drizzle.service';
import { updateVariantStockProjection } from '../../repositories/plant-record.persistence';
import type { TStockStatus } from '@/_db/drizzle/enum/stock-status.enum';
import type { DrizzleTx } from '@/libs/db/types';

export type VariantStockProjection = {
  availableQuantity: number;
  stockStatus: TStockStatus;
};

/**
 * Updates denormalized stock fields on product_variants.
 * Called by the inventory module after every stock mutation (same transaction).
 */
@Injectable()
export class CatalogStockProjectionCommand {
  constructor(private readonly db: DrizzleService) {}

  async update(
    variantId: string,
    snapshot: VariantStockProjection,
    tx: DrizzleTx,
  ): Promise<void> {
    await updateVariantStockProjection(this.db, variantId, snapshot, tx);
  }
}
