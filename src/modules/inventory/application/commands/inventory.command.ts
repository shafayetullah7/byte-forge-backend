import { BadRequestException, Injectable } from '@nestjs/common';
import { InventoryMovementTypeEnum } from '@/_db/drizzle/enum/inventory-movement-type.enum';
import type { DrizzleTx } from '@/libs/db/types';
import { InventoryDomainError } from '../../domain/inventory.errors';
import type { Inventory } from '../../domain/inventory.entity';
import {
  mapInventoryEntityToRow,
  mapInventoryEntityToUpdatePatch,
  mapInventoryRowToEntity,
} from '../../repositories/inventory.repository.mapper';
import { InventoryRepository } from '../../repositories/inventory.repository';
import { SyncVariantProjectionService } from '../services/sync-variant-projection.service';
import type {
  OrderInventoryItem,
  SeedVariantStockParams,
} from './inventory.command.types';

/**
 * Public command API for inventory mutations invoked from other modules (e.g. Order checkout).
 * All order-coupled methods require an active transaction (`tx`).
 */
@Injectable()
export class InventoryCommandService {
  constructor(
    private readonly inventoryRepository: InventoryRepository,
    private readonly syncVariantProjection: SyncVariantProjectionService,
  ) {}

  /**
   * Seeds inventory truth + variant projection for a new variant (plant create / add variant).
   */
  async seedVariantStock(
    params: SeedVariantStockParams,
    tx: DrizzleTx,
  ): Promise<void> {
    const lowStockThreshold = params.lowStockThreshold ?? 5;
    const trackInventory = params.trackInventory ?? true;
    const quantity = Math.max(0, params.quantity);

    let inventory = await this.inventoryRepository.getOrCreateInventory(
      params.variantId,
      params.shopId,
      tx,
      lowStockThreshold,
    );

    inventory = await this.inventoryRepository.update(
      inventory.id,
      {
        quantity,
        lowStockThreshold,
        trackInventory,
      },
      tx,
    );

    if (quantity > 0) {
      await this.inventoryRepository.createMovement(
        {
          inventoryId: inventory.id,
          shopId: params.shopId,
          movementType: InventoryMovementTypeEnum.INITIAL_STOCK,
          quantityChange: quantity,
          previousQuantity: 0,
          newQuantity: quantity,
          previousReserved: 0,
          newReserved: 0,
          referenceType: params.referenceType ?? 'variant_create',
          referenceId: params.referenceId ?? params.variantId,
          reason: params.reason ?? 'Initial stock',
          createdBy: params.userId,
        },
        tx,
      );
    }

    await this.syncVariantProjection.syncFromInventory(
      params.variantId,
      inventory,
      tx,
    );
  }

  async lockOrderVariants(variantIds: string[], tx: DrizzleTx): Promise<void> {
    await this.inventoryRepository.lockVariants(variantIds, tx);
  }

  async reserveForOrder(
    items: OrderInventoryItem[],
    orderId: string,
    userId: string,
    tx: DrizzleTx,
  ): Promise<void> {
    const grouped = this.groupOrderItems(items);
    await this.lockOrderVariants(
      grouped.map((item) => item.variantId),
      tx,
    );
    for (const item of grouped) {
      const row = await this.inventoryRepository.getOrCreateInventory(
        item.variantId,
        item.shopId,
        tx,
      );
      if (row.shopId !== item.shopId) {
        throw new BadRequestException('Order inventory shop is inconsistent');
      }
      const inventory = mapInventoryRowToEntity(row);
      const movements = await this.inventoryRepository.findOrderMovements(
        inventory.id,
        orderId,
        tx,
      );
      const reserved = this.reservedForOrder(movements);
      if (movements.length > 0) {
        if (
          this.isReservationClosed(movements) ||
          reserved !== item.quantity ||
          inventory.reservedQuantity < reserved
        ) {
          throw new BadRequestException(
            'Order inventory reservation is inconsistent',
          );
        }
        continue;
      }

      try {
        inventory.assertCanReserve(item.quantity, item.productName);
      } catch (error) {
        if (error instanceof InventoryDomainError) {
          throw new BadRequestException(error.message);
        }
        throw error;
      }

      if (!inventory.trackInventory) {
        continue;
      }

      const { previousQuantity, previousReserved, newReserved } =
        inventory.reserve(item.quantity);

      await this.inventoryRepository.update(
        inventory.id,
        mapInventoryEntityToUpdatePatch(inventory),
        tx,
      );

      await this.inventoryRepository.createMovement(
        {
          inventoryId: inventory.id,
          shopId: item.shopId,
          movementType: InventoryMovementTypeEnum.ORDER_RESERVED,
          quantityChange: 0,
          previousQuantity,
          newQuantity: previousQuantity,
          previousReserved,
          newReserved,
          referenceType: 'order',
          referenceId: orderId,
          createdBy: userId,
        },
        tx,
      );

      await this.syncProjection(item.variantId, inventory, tx);
    }
  }

  async releaseOrderReservation(
    items: OrderInventoryItem[],
    orderId: string,
    userId: string,
    tx: DrizzleTx,
  ): Promise<void> {
    const grouped = this.groupOrderItems(items);
    await this.lockOrderVariants(
      grouped.map((item) => item.variantId),
      tx,
    );
    for (const item of grouped) {
      const row = await this.inventoryRepository.findByVariantId(
        item.variantId,
        tx,
      );

      if (!row) {
        continue;
      }

      if (row.shopId !== item.shopId) {
        throw new BadRequestException('Order inventory shop is inconsistent');
      }
      const inventory = mapInventoryRowToEntity(row);
      if (!(await this.hasOpenReservation(inventory, item, orderId, tx))) {
        continue;
      }
      const { previousQuantity, previousReserved, newReserved } =
        inventory.releaseReservation(item.quantity);

      await this.inventoryRepository.update(
        inventory.id,
        mapInventoryEntityToUpdatePatch(inventory),
        tx,
      );

      await this.inventoryRepository.createMovement(
        {
          inventoryId: inventory.id,
          shopId: item.shopId,
          movementType: InventoryMovementTypeEnum.ORDER_CANCELLED,
          quantityChange: 0,
          previousQuantity,
          newQuantity: previousQuantity,
          previousReserved,
          newReserved,
          referenceType: 'order',
          referenceId: orderId,
          reason: 'Order cancelled',
          createdBy: userId,
        },
        tx,
      );

      await this.syncProjection(item.variantId, inventory, tx);
    }
  }

  async fulfillOrder(
    items: OrderInventoryItem[],
    orderId: string,
    userId: string,
    tx: DrizzleTx,
  ): Promise<void> {
    const grouped = this.groupOrderItems(items);
    await this.lockOrderVariants(
      grouped.map((item) => item.variantId),
      tx,
    );
    for (const item of grouped) {
      const row = await this.inventoryRepository.findByVariantId(
        item.variantId,
        tx,
      );
      if (!row) continue;

      if (row.shopId !== item.shopId) {
        throw new BadRequestException('Order inventory shop is inconsistent');
      }
      const inventory = mapInventoryRowToEntity(row);
      if (!(await this.hasOpenReservation(inventory, item, orderId, tx))) {
        continue;
      }

      const { previousQuantity, previousReserved, newQuantity, newReserved } =
        inventory.fulfill(item.quantity);

      await this.inventoryRepository.update(
        inventory.id,
        mapInventoryEntityToUpdatePatch(inventory),
        tx,
      );

      await this.inventoryRepository.createMovement(
        {
          inventoryId: inventory.id,
          shopId: item.shopId,
          movementType: InventoryMovementTypeEnum.ORDER_FULFILLED,
          quantityChange: newQuantity - previousQuantity,
          previousQuantity,
          newQuantity,
          previousReserved,
          newReserved,
          referenceType: 'order',
          referenceId: orderId,
          reason: 'Order shipped',
          createdBy: userId,
        },
        tx,
      );

      await this.syncProjection(item.variantId, inventory, tx);
    }
  }

  private async hasOpenReservation(
    inventory: Inventory,
    item: OrderInventoryItem,
    orderId: string,
    tx: DrizzleTx,
  ): Promise<boolean> {
    const movements = await this.inventoryRepository.findOrderMovements(
      inventory.id,
      orderId,
      tx,
    );
    const reserved = this.reservedForOrder(movements);
    const closed = this.isReservationClosed(movements);
    if (closed || reserved === 0) return false;

    if (
      reserved !== item.quantity ||
      inventory.reservedQuantity < reserved ||
      inventory.quantity < reserved
    ) {
      throw new BadRequestException(
        'Order inventory reservation is inconsistent',
      );
    }
    return true;
  }

  private groupOrderItems(items: OrderInventoryItem[]): OrderInventoryItem[] {
    const grouped = new Map<string, OrderInventoryItem>();
    for (const item of items) {
      if (!Number.isSafeInteger(item.quantity) || item.quantity <= 0) {
        throw new BadRequestException('Invalid order inventory quantity');
      }
      const existing = grouped.get(item.variantId);
      const quantity = (existing?.quantity ?? 0) + item.quantity;
      if (
        !Number.isSafeInteger(quantity) ||
        quantity > 2147483647 ||
        (existing && existing.shopId !== item.shopId)
      ) {
        throw new BadRequestException('Invalid grouped order inventory item');
      }
      grouped.set(item.variantId, { ...item, quantity });
    }
    return [...grouped.values()];
  }

  private reservedForOrder(
    movements: Awaited<ReturnType<InventoryRepository['findOrderMovements']>>,
  ): number {
    return movements
      .filter(
        (m) => m.movementType === InventoryMovementTypeEnum.ORDER_RESERVED,
      )
      .reduce((sum, m) => sum + m.newReserved - m.previousReserved, 0);
  }

  private isReservationClosed(
    movements: Awaited<ReturnType<InventoryRepository['findOrderMovements']>>,
  ): boolean {
    return movements.some(
      (m) =>
        m.movementType === InventoryMovementTypeEnum.ORDER_CANCELLED ||
        m.movementType === InventoryMovementTypeEnum.ORDER_FULFILLED,
    );
  }

  private async syncProjection(
    variantId: string,
    inventory: Inventory,
    tx: DrizzleTx,
  ): Promise<void> {
    await this.syncVariantProjection.syncFromInventory(
      variantId,
      mapInventoryEntityToRow(inventory),
      tx,
    );
  }
}
