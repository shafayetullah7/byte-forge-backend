import { CatalogInventoryQuery } from '@/modules/catalog/application/queries/catalog-inventory.query';
import { HttpStatus } from '@nestjs/common';
import { InventoryMovementTypeEnum } from '@/_db/drizzle/enum';
import { ErrorCode } from '@/libs/modules/response/dto/error.schema';
import {
  assertInventoryTracking,
  mapStockMovement,
  persistStockMovement,
  requireOwnedVariant,
} from '../../stock-movement.helpers';

describe('shared stock movement execution', () => {
  const tx = {} as never;
  const i18n = { t: (key: string) => key } as never;
  const variant = { id: 'variant', sku: 'sku' };
  const payload = {
    inventoryId: 'inventory',
    shopId: 'shop',
    movementType: InventoryMovementTypeEnum.DAMAGED,
    quantityChange: -2,
    previousQuantity: 10,
    newQuantity: 8,
    previousReserved: 3,
    newReserved: 3,
    referenceType: null,
    referenceId: null,
    reason: null,
    createdBy: 'seller',
  };

  it('rejects missing owned variants before stock operations', async () => {
    const execute = jest.fn().mockResolvedValue([]);
    const limit = jest.fn().mockReturnValue({ execute });
    const where = jest.fn().mockReturnValue({ limit });
    const innerJoin = jest.fn().mockReturnValue({ where });
    const from = jest.fn().mockReturnValue({ innerJoin });
    const select = jest.fn().mockReturnValue({ from });
    const db = { client: { select } } as never;
    const catalogInventory = new CatalogInventoryQuery(db);

    await expect(
      requireOwnedVariant(
        catalogInventory,
        i18n,
        'shop',
        'product',
        'variant',
        'en',
      ),
    ).rejects.toMatchObject({
      statusCode: HttpStatus.NOT_FOUND,
      errorCode: ErrorCode.NOT_FOUND,
    });
    expect(limit).toHaveBeenCalledWith(1);
    execute.mockResolvedValueOnce([
      { variantId: 'variant', variantSku: 'sku' },
    ]);
    await expect(
      requireOwnedVariant(
        catalogInventory,
        i18n,
        'shop',
        'product',
        'variant',
        'en',
      ),
    ).resolves.toEqual(variant);
  });

  it('preserves the disabled-tracking error', () => {
    expect(() =>
      assertInventoryTracking({ trackInventory: false }, i18n, 'en'),
    ).toThrow('message.validation.inventory.trackingDisabled');
    expect(() =>
      assertInventoryTracking({ trackInventory: true }, i18n, 'en'),
    ).not.toThrow();
  });

  it('updates stock, records the movement, then synchronizes the projection', async () => {
    const calls: string[] = [];
    const updated = { quantity: 8, reservedQuantity: 3 };
    const movement = { ...payload, id: 'movement', createdAt: new Date(0) };
    const repository = {
      update: jest.fn().mockImplementation(() => {
        calls.push('update');
        return Promise.resolve(updated);
      }),
      createMovement: jest.fn().mockImplementation(() => {
        calls.push('movement');
        return Promise.resolve(movement);
      }),
    };
    const projection = {
      syncFromInventory: jest.fn().mockImplementation(() => {
        calls.push('projection');
        return Promise.resolve();
      }),
    };

    const result = await persistStockMovement(
      repository as never,
      projection as never,
      variant,
      payload,
      tx,
    );
    expect(calls).toEqual(['update', 'movement', 'projection']);
    expect(repository.update).toHaveBeenCalledWith(
      'inventory',
      { quantity: 8 },
      tx,
    );
    expect(repository.createMovement).toHaveBeenCalledWith(payload, tx);
    expect(projection.syncFromInventory).toHaveBeenCalledWith(
      'variant',
      updated,
      tx,
    );
    expect(result).toEqual({ updated, movement });
    expect(mapStockMovement(result.movement, variant)).toEqual({
      id: 'movement',
      inventoryId: 'inventory',
      variantId: 'variant',
      variantSku: 'sku',
      variantName: null,
      movementType: InventoryMovementTypeEnum.DAMAGED,
      quantityChange: -2,
      previousQuantity: 10,
      newQuantity: 8,
      previousReserved: 3,
      newReserved: 3,
      referenceType: null,
      referenceId: null,
      reason: null,
      createdBy: 'seller',
      createdAt: new Date(0),
    });
  });

  it('does not synchronize projections after a failed movement insert', async () => {
    const repository = {
      update: jest.fn().mockResolvedValue({ quantity: 8, reservedQuantity: 3 }),
      createMovement: jest.fn().mockRejectedValue(new Error('Insert failed')),
    };
    const projection = { syncFromInventory: jest.fn() };

    await expect(
      persistStockMovement(
        repository as never,
        projection as never,
        variant,
        payload,
        tx,
      ),
    ).rejects.toThrow('Insert failed');
    expect(projection.syncFromInventory).not.toHaveBeenCalled();
  });
});
