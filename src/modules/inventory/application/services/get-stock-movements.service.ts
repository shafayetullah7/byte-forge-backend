import { Injectable, Logger } from '@nestjs/common';
import { DrizzleService } from '@/_db/drizzle/drizzle.service';
import { CatalogInventoryQuery } from '@/modules/catalog/application/queries/catalog-inventory.query';
import {
  readInventoryMovementPage,
  readProductInventoryRecords,
} from '../../repositories/inventory-read.queries';
import { InventoryMovementTypeEnum } from '@/_db/drizzle/enum';

@Injectable()
export class GetStockMovementsService {
  private readonly logger = new Logger(GetStockMovementsService.name);

  constructor(
    private readonly db: DrizzleService,
    private readonly catalogInventory: CatalogInventoryQuery,
  ) {}

  async execute(
    shopId: string,
    productId: string,
    filters: {
      variantId?: string;
      movementType?: InventoryMovementTypeEnum;
      startDate?: string;
      endDate?: string;
    },
    page: number,
    limit: number,
  ) {
    try {
      // First verify the product belongs to the shop
      const product = await this.catalogInventory.findOwnedProduct(
        shopId,
        productId,
      );

      if (!product) {
        return { movements: [], meta: { total: 0, page, limit, pages: 0 } };
      }

      // Get all inventory records for this product's variants
      const inventoryRecords = await readProductInventoryRecords(
        this.db,
        shopId,
        productId,
        filters.variantId,
      );

      if (inventoryRecords.length === 0) {
        return { movements: [], meta: { total: 0, page, limit, pages: 0 } };
      }

      const inventoryIds = inventoryRecords.map((r) => r.inventory.id);

      // Build variant map
      const variantMap = new Map(
        inventoryRecords.map((r) => [
          r.inventory.id,
          {
            variantId: r.product_variants.id,
            sku: r.product_variants.sku,
          },
        ]),
      );

      const { total, movements } = await readInventoryMovementPage(
        this.db,
        shopId,
        inventoryIds,
        filters,
        page,
        limit,
      );

      const mappedMovements = movements.map((m) => {
        const variantInfo = variantMap.get(m.inventoryId);
        return {
          id: m.id,
          inventoryId: m.inventoryId,
          variantId: variantInfo?.variantId ?? '',
          variantSku: variantInfo?.sku ?? null,
          variantName: null,
          movementType: m.movementType,
          quantityChange: m.quantityChange,
          previousQuantity: m.previousQuantity,
          newQuantity: m.newQuantity,
          previousReserved: m.previousReserved,
          newReserved: m.newReserved,
          referenceType: m.referenceType,
          referenceId: m.referenceId,
          reason: m.reason,
          createdBy: m.createdBy,
          createdAt: m.createdAt,
        };
      });

      return {
        movements: mappedMovements,
        meta: {
          total,
          page,
          limit,
          pages: Math.ceil(total / limit) || 0,
        },
      };
    } catch (error) {
      this.logger.error(
        `Failed to fetch stock movements for product ${productId} in shop ${shopId}`,
        error instanceof Error ? error.stack : undefined,
      );
      throw error;
    }
  }
}
