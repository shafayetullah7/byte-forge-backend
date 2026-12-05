import { InventoryMovementTypeEnum } from '@/_db/drizzle/enum/inventory-movement-type.enum';
import type { DrizzleTx } from '@/libs/db/types';
import type { TInventory } from '../../../../repositories/inventory.repository.mapper';
import { InventoryCommandService } from '../../inventory.command';

describe('InventoryCommandService reservation release', () => {
  const tx = {} as DrizzleTx;
  const item = { variantId: 'variant', shopId: 'shop', quantity: 2 };
  const row: TInventory = {
    id: 'inventory',
    variantId: item.variantId,
    shopId: item.shopId,
    quantity: 10,
    reservedQuantity: 5,
    lowStockThreshold: 2,
    trackInventory: true,
    allowBackorder: false,
    createdAt: new Date(),
    updatedAt: new Date(),
  };

  function setup(inventory: TInventory | undefined) {
    const repository = {
      acquireAdvisoryLock: jest.fn().mockResolvedValue(undefined),
      findByVariantId: jest.fn().mockResolvedValue(inventory),
      update: jest.fn().mockResolvedValue(undefined),
      createMovement: jest.fn().mockResolvedValue(undefined),
    };
    const projection = {
      syncFromInventory: jest.fn().mockResolvedValue(undefined),
    };
    const command = new InventoryCommandService(
      repository as never,
      projection as never,
    );
    return { command, repository, projection };
  }

  it('locks before reading and uses the same transaction throughout', async () => {
    const { command, repository, projection } = setup(row);

    await command.releaseOrderReservation([item], 'order', 'user', tx);

    expect(repository.acquireAdvisoryLock).toHaveBeenCalledWith(
      item.variantId,
      tx,
    );
    expect(
      repository.acquireAdvisoryLock.mock.invocationCallOrder[0],
    ).toBeLessThan(repository.findByVariantId.mock.invocationCallOrder[0]);
    expect(repository.findByVariantId).toHaveBeenCalledWith(item.variantId, tx);
    expect(repository.update).toHaveBeenCalledWith(
      row.id,
      { quantity: 10, reservedQuantity: 3 },
      tx,
    );
    expect(repository.createMovement).toHaveBeenCalledWith(
      expect.objectContaining({
        movementType: InventoryMovementTypeEnum.ORDER_CANCELLED,
        previousReserved: 5,
        newReserved: 3,
        referenceId: 'order',
      }),
      tx,
    );
    expect(projection.syncFromInventory).toHaveBeenCalledWith(
      item.variantId,
      expect.objectContaining({ quantity: 10, reservedQuantity: 3 }),
      tx,
    );
  });

  it('does not create or mutate missing inventory', async () => {
    const { command, repository, projection } = setup(undefined);

    await command.releaseOrderReservation([item], 'order', 'user', tx);

    expect(repository.update).not.toHaveBeenCalled();
    expect(repository.createMovement).not.toHaveBeenCalled();
    expect(projection.syncFromInventory).not.toHaveBeenCalled();
  });

  it('does not mutate untracked inventory', async () => {
    const { command, repository, projection } = setup({
      ...row,
      trackInventory: false,
    });

    await command.releaseOrderReservation([item], 'order', 'user', tx);

    expect(repository.update).not.toHaveBeenCalled();
    expect(repository.createMovement).not.toHaveBeenCalled();
    expect(projection.syncFromInventory).not.toHaveBeenCalled();
  });

  it('does not reduce the reserved quantity below zero', async () => {
    const { command, repository } = setup({ ...row, reservedQuantity: 1 });

    await command.releaseOrderReservation([item], 'order', 'user', tx);

    expect(repository.update).toHaveBeenCalledWith(
      row.id,
      { quantity: 10, reservedQuantity: 0 },
      tx,
    );
  });
});
