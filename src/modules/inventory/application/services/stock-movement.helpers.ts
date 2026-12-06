import { HttpStatus } from '@nestjs/common';
import { and, eq } from 'drizzle-orm';
import type { DrizzleService } from '@/_db/drizzle/drizzle.service';
import { productVariantsTable, productsTable } from '@/_db/drizzle/schema';
import type { DrizzleTx } from '@/libs/db/types';
import { CustomException } from '@/libs/exceptions/custom.exception';
import { ErrorCode } from '@/libs/modules/response/dto/error.schema';
import type { I18nService } from 'nestjs-i18n';
import type { InventoryRepository } from '../../repositories/inventory.repository';
import type { SyncVariantProjectionService } from './sync-variant-projection.service';

export const MAX_INT32 = 2147483647;

export async function requireOwnedVariant(
  db: DrizzleService,
  i18n: I18nService,
  shopId: string,
  productId: string,
  variantId: string,
  lang: string,
) {
  const [variantRecord] = await db.client
    .select({
      variantId: productVariantsTable.id,
      variantSku: productVariantsTable.sku,
      productId: productsTable.id,
      shopId: productsTable.shopId,
    })
    .from(productVariantsTable)
    .innerJoin(
      productsTable,
      eq(productVariantsTable.productId, productsTable.id),
    )
    .where(
      and(
        eq(productsTable.shopId, shopId),
        eq(productsTable.id, productId),
        eq(productVariantsTable.id, variantId),
      ),
    )
    .limit(1)
    .execute();

  if (!variantRecord) {
    throw new CustomException({
      message: i18n.t('message.error.variantNotFound', { lang }),
      statusCode: HttpStatus.NOT_FOUND,
      errorCode: ErrorCode.NOT_FOUND,
    });
  }

  return { id: variantRecord.variantId, sku: variantRecord.variantSku };
}

export function assertInventoryTracking(
  inventory: { trackInventory: boolean },
  i18n: I18nService,
  lang: string,
): void {
  if (!inventory.trackInventory) {
    throw new CustomException({
      message: i18n.t('message.validation.inventory.trackingDisabled', {
        lang,
      }),
      statusCode: HttpStatus.BAD_REQUEST,
      errorCode: ErrorCode.VALIDATION_ERROR,
    });
  }
}

type MovementPayload = Parameters<InventoryRepository['createMovement']>[0];
type Movement = Awaited<ReturnType<InventoryRepository['createMovement']>>;
type Variant = { id: string; sku: string | null };

/** The caller owns the transaction and validates the operation-specific rules. */
export async function persistStockMovement(
  repository: InventoryRepository,
  projection: SyncVariantProjectionService,
  variant: Variant,
  payload: MovementPayload & { newQuantity: number },
  tx: DrizzleTx,
) {
  const updated = await repository.update(
    payload.inventoryId,
    { quantity: payload.newQuantity },
    tx,
  );
  const movement = await repository.createMovement(payload, tx);
  await projection.syncFromInventory(variant.id, updated, tx);
  return { updated, movement };
}

export function mapStockMovement(movement: Movement, variant: Variant) {
  return {
    id: movement.id,
    inventoryId: movement.inventoryId,
    variantId: variant.id,
    variantSku: variant.sku,
    variantName: null,
    movementType: movement.movementType,
    quantityChange: movement.quantityChange,
    previousQuantity: movement.previousQuantity,
    newQuantity: movement.newQuantity,
    previousReserved: movement.previousReserved,
    newReserved: movement.newReserved,
    referenceType: movement.referenceType,
    referenceId: movement.referenceId,
    reason: movement.reason,
    createdBy: movement.createdBy,
    createdAt: movement.createdAt,
  };
}
