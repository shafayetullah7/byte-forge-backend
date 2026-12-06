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
  MAX_INT32,
  persistStockMovement,
  requireOwnedVariant,
} from './stock-movement.helpers';

@Injectable()
export class AdjustStockService {
  private readonly logger = new Logger(AdjustStockService.name);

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
      quantityChange: number;
      referenceType?: string;
      referenceId?: string;
      reason: string;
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
      const newQuantity = previousQuantity + data.quantityChange;

      // Validate: resulting quantity cannot be negative
      if (newQuantity < 0) {
        throw new CustomException({
          message: this.i18n.t(
            'message.validation.inventory.insufficientStock',
            {
              lang,
              args: {
                current: previousQuantity,
                requested: Math.abs(data.quantityChange),
              },
            },
          ),
          statusCode: HttpStatus.BAD_REQUEST,
          errorCode: ErrorCode.VALIDATION_ERROR,
        });
      }

      // Validate: resulting quantity cannot exceed integer max
      if (newQuantity > MAX_INT32) {
        throw new CustomException({
          message: this.i18n.t('message.validation.inventory.stockOverflow', {
            lang,
          }),
          statusCode: HttpStatus.BAD_REQUEST,
          errorCode: ErrorCode.VALIDATION_ERROR,
        });
      }

      // Validate: reserved cannot exceed quantity
      if (data.quantityChange < 0 && newQuantity < previousReserved) {
        throw new CustomException({
          message: this.i18n.t(
            'message.validation.inventory.reservedExceedsQuantity',
            { lang },
          ),
          statusCode: HttpStatus.BAD_REQUEST,
          errorCode: ErrorCode.VALIDATION_ERROR,
        });
      }

      const newReserved = previousReserved;

      // Determine movement type based on direction
      const movementType =
        data.quantityChange > 0
          ? InventoryMovementTypeEnum.RESTOCK
          : InventoryMovementTypeEnum.ADJUSTMENT;

      const { updated, movement } = await persistStockMovement(
        this.inventoryRepository,
        this.syncVariantProjection,
        variant,
        {
          inventoryId: inventory.id,
          shopId,
          movementType,
          quantityChange: data.quantityChange,
          previousQuantity,
          newQuantity,
          previousReserved,
          newReserved,
          referenceType: data.referenceType ?? null,
          referenceId: data.referenceId ?? null,
          reason: data.reason,
          createdBy: userId,
        },
        tx,
      );

      this.logger.log(
        `Adjusted variant ${variant.id} by ${data.quantityChange} units. ` +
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
