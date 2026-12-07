import { CustomException } from '@/libs/exceptions/custom.exception';
import { MergeGuestCartCommand } from '../../merge-guest-cart.command';

describe('automatic guest cart merge', () => {
  function setup() {
    const tx = { execute: jest.fn().mockResolvedValue(undefined) };
    const userCart = { id: 'user-cart', userId: 'buyer', guestToken: null };
    const guestCart = { id: 'guest-cart', userId: null, guestToken: 'guest' };
    const queries = {
      getCartByUserId: jest.fn().mockResolvedValue(userCart),
      getCartByGuestToken: jest.fn().mockResolvedValue(guestCart),
      getCartItemsByCartId: jest
        .fn()
        .mockResolvedValue([
          { id: 'guest-item', variantId: 'variant', quantity: 20 },
        ]),
      getCartItem: jest.fn().mockResolvedValue({
        id: 'user-item',
        quantity: 990,
      }),
    };
    const commands = {
      createCart: jest.fn(),
      updateCart: jest.fn(),
      createCartItem: jest.fn(),
      updateCartItem: jest.fn(),
      deleteAllCartItems: jest.fn(),
      deleteCart: jest.fn(),
    };
    const db = {
      transaction: (callback: (value: typeof tx) => Promise<unknown>) =>
        callback(tx),
    };
    const command = new MergeGuestCartCommand(
      queries as never,
      commands as never,
      db as never,
    );
    return { command, queries, commands, tx, guestCart };
  }

  it('caps the combined quantity and consumes the guest cart', async () => {
    const { command, commands, tx } = setup();

    await command.execute('buyer', 'guest');

    expect(commands.updateCartItem).toHaveBeenCalledWith(
      'user-item',
      { quantity: 999 },
      { tx },
    );
    expect(commands.deleteAllCartItems).toHaveBeenCalledWith('guest-cart', {
      tx,
    });
    expect(commands.deleteCart).toHaveBeenCalledWith('guest-cart', { tx });
  });

  it('rejects a guest cart that is already owned by another buyer', async () => {
    const { command, commands, queries, guestCart } = setup();
    queries.getCartByGuestToken.mockResolvedValueOnce({
      ...guestCart,
      userId: 'other',
    });

    await expect(command.execute('buyer', 'guest')).rejects.toBeInstanceOf(
      CustomException,
    );
    expect(commands.updateCartItem).not.toHaveBeenCalled();
    expect(commands.updateCart).not.toHaveBeenCalled();
    expect(commands.deleteCart).not.toHaveBeenCalled();
  });

  it('transfers the guest cart only to the authenticated owner', async () => {
    const { command, queries, commands, tx } = setup();
    queries.getCartByUserId.mockResolvedValueOnce(undefined);

    await command.execute('buyer', 'guest');

    expect(commands.updateCart).toHaveBeenCalledWith(
      'guest-cart',
      { userId: 'buyer', guestToken: null },
      { tx },
    );
    expect(commands.deleteCart).not.toHaveBeenCalled();
  });
});
