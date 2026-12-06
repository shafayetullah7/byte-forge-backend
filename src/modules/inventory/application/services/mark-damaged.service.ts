import { Injectable, Logger, HttpStatus } from '@nestjs/common';
import { DrizzleService } from '@/_db/drizzle/drizzle.service';
import { CatalogInventoryQuery } from '@/modules/catalog/application/queries/catalog-inventory.query';
import { InventoryMovementTypeEnum } from '@/_db/drizzle/enum';
import { InventoryRepository } from '@/modules/inventory/repositories/inventory.repository';
import { SyncVariantProjectionService } from '@/modules/inventory/application/services/sync-variant-projection.service';
import { CustomException } from '@/libs/exceptions/custom.exception';
import { ErrorCode } from '@/libs/modules/response/dto/error.schema';
import { I18nService } from 'nestjs-i18n';
import {
  assertInventoryTracking,
  mapStockMovement,
  persistStockMovement,
  requireOwnedVariant,
} from './stock-movement.helpers';

@Injectable()
export class MarkDamagedService {
  private readonly logger = new Logger(MarkDamagedService.name);

  constructor(
    private readonly db: DrizzleService,
    private readonly catalogInventory: CatalogInventoryQuery,
    private readonly inventoryRepository: InventoryRepository,
    private readonly syncVariantProjection: SyncVariantProjectionService,
    private readonly i18n: I18nService,
  ) {}

  async execute(
    shopId: string,
    productId: string,
    userId: string,
    data: {
      variantId: string;
      quantity: number;
      reason?: string;
    },
    lang: string,
  ) {
    const variant = await requireOwnedVariant(
      this.catalogInventory,
      this.i18n,
      shopId,
      productId,
      data.variantId,
      lang,
    );

    // Execute in transaction: get/create inventory, lock, validate, update, create movement
    return await this.db.transaction(async (tx) => {
      // Get or create inventory record with advisory lock
      const inventory = await this.inventoryRepository.getOrCreateInventory(
        variant.id,
        shopId,
        tx,
      );

      assertInventoryTracking(inventory, this.i18n, lang);

      const previousQuantity = inventory.quantity;
      const previousReserved = inventory.reservedQuantity;
      const availableQuantity = previousQuantity - previousReserved;

      // Validate: cannot damage more than available stock
      if (data.quantity > availableQuantity) {
        throw new CustomException({
          message: this.i18n.t(
            'message.validation.inventory.damagedExceedsAvailable',
            {
              lang,
              args: { available: availableQuantity, requested: data.quantity },
            },
          ),
          statusCode: HttpStatus.BAD_REQUEST,
          errorCode: ErrorCode.VALIDATION_ERROR,
        });
      }

      const newQuantity = previousQuantity - data.quantity;
      const newReserved = previousReserved;

      const { updated, movement } = await persistStockMovement(
        this.inventoryRepository,
        this.syncVariantProjection,
        variant,
        {
          inventoryId: inventory.id,
          shopId,
          movementType: InventoryMovementTypeEnum.DAMAGED,
          quantityChange: -data.quantity,
          previousQuantity,
          newQuantity,
          previousReserved,
          newReserved,
          referenceType: null,
          referenceId: null,
          reason: data.reason ?? null,
          createdBy: userId,
        },
        tx,
      );

      this.logger.log(
        `Marked ${data.quantity} units as damaged for variant ${variant.id}. ` +
          `Quantity: ${previousQuantity} -> ${newQuantity}`,
      );

      return {
        movement: mapStockMovement(movement, variant),
        newQuantity: updated.quantity,
        newReserved: updated.reservedQuantity,
      };
    });
  }
}
