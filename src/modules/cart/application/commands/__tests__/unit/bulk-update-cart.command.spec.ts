import { BulkUpdateCartCommand } from '../../bulk-update-cart.command';

describe('BulkUpdateCartCommand savepoints', () => {
  it('continues after a failed delete and reports only successful removals', async () => {
    const first = {};
    const second = {};
    const third = {};
    const savepoints = [first, second, third];
    const tx = {
      transaction: jest.fn((callback: (itemTx: object) => Promise<unknown>) =>
        callback(savepoints.shift()!),
      ),
    };
    const repository = {
      getCartById: jest
        .fn()
        .mockResolvedValue({ id: 'cart', userId: 'buyer', guestToken: null }),
      getCartItemById: jest
        .fn()
        .mockResolvedValueOnce({ cartId: 'cart', variantId: 'first-variant' })
        .mockResolvedValueOnce({ cartId: 'cart', variantId: 'second-variant' })
        .mockResolvedValueOnce(undefined),
    };
    const commands = {
      deleteCartItem: jest
        .fn()
        .mockRejectedValueOnce(new Error('Write failed'))
        .mockResolvedValueOnce(undefined),
    };
    const db = {
      transaction: (callback: (value: typeof tx) => Promise<unknown>) =>
        callback(tx),
    };
    const command = new BulkUpdateCartCommand(
      repository as never,
      commands as never,
      db as never,
    );

    await expect(
      command.execute({
        cartId: 'cart',
        owner: { userId: 'buyer' },
        items: [
          { itemId: 'first', quantity: 0 },
          { itemId: 'second', quantity: 0 },
          { itemId: 'missing', quantity: 0 },
        ],
      }),
    ).resolves.toEqual({
      updated: [],
      removed: [{ itemId: 'second', variantId: 'second-variant' }],
      errors: [
        { itemId: 'first', error: 'Failed to update item' },
        { itemId: 'missing', error: 'Cart item not found' },
      ],
    });
    expect(tx.transaction).toHaveBeenCalledTimes(3);
    expect(commands.deleteCartItem).toHaveBeenNthCalledWith(1, 'first', {
      tx: first,
    });
    expect(commands.deleteCartItem).toHaveBeenNthCalledWith(2, 'second', {
      tx: second,
    });
  });
});
