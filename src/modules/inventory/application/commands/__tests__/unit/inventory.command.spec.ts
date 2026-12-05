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
      lockVariants: jest.fn().mockResolvedValue(undefined),
      findOrderMovements: jest.fn().mockResolvedValue(
        inventory?.trackInventory
          ? [
              {
                movementType: InventoryMovementTypeEnum.ORDER_RESERVED,
                previousReserved: 0,
                newReserved: 2,
              },
            ]
          : [],
      ),
      findByVariantId: jest.fn().mockResolvedValue(inventory),
      getOrCreateInventory: jest.fn().mockResolvedValue(inventory),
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

    expect(repository.lockVariants).toHaveBeenCalledWith([item.variantId], tx);
    expect(repository.lockVariants.mock.invocationCallOrder[0]).toBeLessThan(
      repository.findByVariantId.mock.invocationCallOrder[0],
    );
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

  it('rejects inconsistent reservations instead of consuming unrelated stock', async () => {
    const { command, repository } = setup({ ...row, reservedQuantity: 1 });

    await expect(
      command.releaseOrderReservation([item], 'order', 'user', tx),
    ).rejects.toThrow('Order inventory reservation is inconsistent');
    expect(repository.update).not.toHaveBeenCalled();
  });

  it('does not release a reservation twice', async () => {
    const { command, repository } = setup(row);
    repository.findOrderMovements.mockResolvedValueOnce([
      {
        movementType: InventoryMovementTypeEnum.ORDER_RESERVED,
        previousReserved: 0,
        newReserved: 2,
      },
      { movementType: InventoryMovementTypeEnum.ORDER_CANCELLED },
    ]);

    await command.releaseOrderReservation([item], 'order', 'user', tx);

    expect(repository.update).not.toHaveBeenCalled();
    expect(repository.createMovement).not.toHaveBeenCalled();
  });

  it('does not fulfill stock that was never reserved for the order', async () => {
    const { command, repository } = setup(row);
    repository.findOrderMovements.mockResolvedValueOnce([]);

    await command.fulfillOrder([item], 'order', 'user', tx);

    expect(repository.update).not.toHaveBeenCalled();
  });

  it('rejects a reservation retry with a changed quantity', async () => {
    const { command, repository } = setup(row);
    await expect(
      command.reserveForOrder([{ ...item, quantity: 3 }], 'order', 'user', tx),
    ).rejects.toThrow('Order inventory reservation is inconsistent');
    expect(repository.update).not.toHaveBeenCalled();
  });

  it('treats an identical open reservation retry as a no-op', async () => {
    const { command, repository } = setup(row);
    await command.reserveForOrder([item], 'order', 'user', tx);
    expect(repository.update).not.toHaveBeenCalled();
    expect(repository.createMovement).not.toHaveBeenCalled();
  });

  it('aggregates repeated variants into one reservation movement', async () => {
    const { command, repository } = setup(row);
    repository.findOrderMovements.mockResolvedValueOnce([]);
    await command.reserveForOrder([item, item], 'order', 'user', tx);
    expect(repository.update).toHaveBeenCalledWith(
      row.id,
      { quantity: 10, reservedQuantity: 9 },
      tx,
    );
    expect(repository.createMovement).toHaveBeenCalledTimes(1);
  });

  it('rejects inventory belonging to another shop', async () => {
    const { command, repository } = setup({ ...row, shopId: 'other' });
    await expect(
      command.reserveForOrder([item], 'order', 'user', tx),
    ).rejects.toThrow('Order inventory shop is inconsistent');
    expect(repository.update).not.toHaveBeenCalled();
  });
});
