import { ProductStatusEnum } from '@/_db/drizzle/enum';
import { MergeCartCommand } from '../../merge-cart.command';

describe('MergeCartCommand regression', () => {
  it('isolates failed writes and reads the merged cart in the outer transaction', async () => {
    const first = {};
    const second = {};
    const third = {};
    const savepoints = [first, second, third];
    const tx = {
      transaction: jest.fn((callback: (itemTx: object) => Promise<unknown>) =>
        callback(savepoints.shift()!),
      ),
    };
    const cart = {
      id: 'cart',
      userId: 'buyer',
      guestToken: null,
      items: [],
      createdAt: new Date(),
    };
    const repository = {
      getCartById: jest.fn().mockResolvedValue(cart),
      getVariantForCartOperation: jest.fn().mockResolvedValue({
        isActive: true,
        product: { status: ProductStatusEnum.ACTIVE },
      }),
      getInventoryByVariantId: jest.fn().mockResolvedValue(null),
      getCartItem: jest
        .fn()
        .mockResolvedValueOnce(undefined)
        .mockResolvedValueOnce(undefined)
        .mockResolvedValueOnce({ id: 'existing', quantity: 999 }),
      getCartWithItemsById: jest.fn().mockResolvedValue(cart),
      getInventoryByVariantIds: jest.fn().mockResolvedValue([]),
    };
    const commands = {
      createCartItem: jest
        .fn()
        .mockRejectedValueOnce(new Error('Write failed'))
        .mockResolvedValueOnce({ id: 'new-item' }),
      updateCartItem: jest.fn(),
    };
    const db = {
      transaction: (callback: (value: typeof tx) => Promise<unknown>) =>
        callback(tx),
    };
    const command = new MergeCartCommand(
      repository as never,
      commands as never,
      db as never,
    );

    const result = await command.execute({
      cartId: 'cart',
      owner: { userId: 'buyer' },
      guestItems: [
        { variantId: 'first', quantity: 1 },
        { variantId: 'second', quantity: 2 },
        { variantId: 'third', quantity: 1 },
      ],
    });

    expect(result.mergedCount).toBe(1);
    expect(result.failedItems).toEqual([
      { variantId: 'first', reason: 'Failed to merge item' },
      { variantId: 'third', reason: 'Quantity cannot exceed 999' },
    ]);
    expect(tx.transaction).toHaveBeenCalledTimes(3);
    expect(repository.getInventoryByVariantId).toHaveBeenNthCalledWith(
      1,
      'first',
      first,
    );
    expect(commands.createCartItem).toHaveBeenNthCalledWith(
      2,
      { cartId: 'cart', variantId: 'second', quantity: 2 },
      { tx: second },
    );
    expect(commands.updateCartItem).not.toHaveBeenCalled();
    expect(repository.getCartWithItemsById).toHaveBeenCalledWith('cart', tx);
    expect(repository.getInventoryByVariantIds).toHaveBeenCalledWith([], tx);
  });
});
