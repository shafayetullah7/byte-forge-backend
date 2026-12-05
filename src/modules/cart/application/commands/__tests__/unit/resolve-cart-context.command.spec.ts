import { ResolveCartContextCommand } from '../../resolve-cart-context.command';

describe('ResolveCartContextCommand', () => {
  function setup() {
    const savepoint = {};
    const tx = {
      execute: jest.fn().mockResolvedValue(undefined),
      transaction: jest.fn((callback: (value: object) => Promise<unknown>) =>
        callback(savepoint),
      ),
    };
    const query = {
      getCartByUserId: jest.fn().mockResolvedValue(undefined),
      getCartByGuestToken: jest.fn().mockResolvedValue(undefined),
    };
    const commands = {
      createCart: jest.fn().mockResolvedValue({ id: 'new-cart' }),
    };
    const db = {
      transaction: (callback: (value: typeof tx) => Promise<unknown>) =>
        callback(tx),
    };
    const command = new ResolveCartContextCommand(
      query as never,
      commands as never,
      db as never,
    );
    return { command, query, commands, tx, savepoint };
  }

  it('locks the owner before checking for a user cart', async () => {
    const { command, query, commands, tx, savepoint } = setup();

    await expect(command.execute({ userId: 'user' })).resolves.toEqual({
      userId: 'user',
      cartId: 'new-cart',
    });
    expect(tx.execute.mock.invocationCallOrder[0]).toBeLessThan(
      query.getCartByUserId.mock.invocationCallOrder[0],
    );
    expect(commands.createCart).toHaveBeenCalledWith(
      { userId: 'user' },
      { tx: savepoint },
    );
  });

  it('recovers a wrapped unique violation after the savepoint fails', async () => {
    const { command, query, commands, tx } = setup();
    commands.createCart.mockRejectedValueOnce(
      new Error('Insert failed', { cause: { code: '23505' } }),
    );
    query.getCartByGuestToken
      .mockResolvedValueOnce(undefined)
      .mockResolvedValueOnce({ id: 'existing-cart' });

    await expect(command.execute({ guestToken: 'guest' })).resolves.toEqual({
      guestToken: 'guest',
      cartId: 'existing-cart',
    });
    expect(tx.transaction).toHaveBeenCalledTimes(1);
    expect(query.getCartByGuestToken).toHaveBeenNthCalledWith(2, 'guest', {
      tx,
      lock: true,
    });
  });

  it('propagates unrelated database failures', async () => {
    const { command, query, commands } = setup();
    const failure = new Error('Database unavailable');
    commands.createCart.mockRejectedValueOnce(failure);

    await expect(command.execute({ guestToken: 'guest' })).rejects.toBe(
      failure,
    );
    expect(query.getCartByGuestToken).toHaveBeenCalledTimes(1);
  });
});
