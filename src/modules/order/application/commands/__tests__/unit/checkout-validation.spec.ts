import { NotFoundException } from '@nestjs/common';
import { ProductStatusEnum, ShopStatusEnum } from '@/_db/drizzle/enum';
import { PaymentMethodEnum } from '@/_db/drizzle/enum/payment-method.enum';
import { PlaceOrderCommand } from '../../place-order.command';

describe('PlaceOrderCommand checkout validation', () => {
  function setup() {
    const tx = {};
    const cart = {
      id: 'cart',
      userId: 'buyer',
      items: [
        {
          id: 'item',
          variantId: 'variant',
          quantity: 2,
          variant: {
            isActive: true,
            product: {
              status: ProductStatusEnum.ACTIVE,
              shop: {
                id: 'shop',
                status: ShopStatusEnum.ACTIVE as string,
                isVerified: true,
              },
            },
          },
        },
      ],
    };
    const integration = {
      getCartById: jest.fn().mockResolvedValue(cart),
      getCartWithItemsAndShopById: jest.fn().mockResolvedValue(cart),
      getInventoryByVariantIds: jest.fn(),
    };
    const orderRepository = {
      findCheckoutGroup: jest.fn().mockResolvedValue(undefined),
      createOrderGroup: jest.fn(),
    };
    const db = {
      transaction: (callback: (value: typeof tx) => Promise<unknown>) =>
        callback(tx),
    };
    const addressService = {
      getAddressById: jest.fn().mockResolvedValue({ userId: 'buyer' }),
    };
    const command = new PlaceOrderCommand(
      integration as never,
      addressService as never,
      orderRepository as never,
      db as never,
      { resolveActivePaymentMethod: jest.fn() } as never,
      {} as never,
      {} as never,
      {} as never,
      {} as never,
      { createPending: jest.fn() } as never,
    );
    const params = {
      cartId: 'cart',
      userId: 'buyer',
      addressId: 'address',
      itemIds: ['item'],
      paymentMethod: PaymentMethodEnum.COD,
    };
    return {
      command,
      integration,
      params,
      orderRepository,
      cart,
      tx,
      addressService,
    };
  }

  it('rejects a stale or partially invalid selection under the cart lock', async () => {
    const { command, integration, params, orderRepository, tx } = setup();

    await expect(
      command.execute({ ...params, itemIds: ['item', 'missing'] }),
    ).rejects.toThrow('No valid items selected for order');
    expect(integration.getCartById).toHaveBeenCalledWith('cart', {
      tx,
      lock: true,
    });
    expect(integration.getCartWithItemsAndShopById).toHaveBeenCalledWith(
      'cart',
      tx,
    );
    expect(orderRepository.createOrderGroup).not.toHaveBeenCalled();
  });

  it('rejects a cart belonging to another buyer', async () => {
    const { command, integration, params, cart } = setup();
    cart.userId = 'other';

    await expect(command.execute(params)).rejects.toThrow('Cart not found');
    expect(integration.getCartWithItemsAndShopById).not.toHaveBeenCalled();
  });

  it.each([null, { userId: 'another-buyer' }])(
    'returns the same not-found response for an unavailable shipping address',
    async (address) => {
      const { command, integration, params, orderRepository, addressService } =
        setup();
      addressService.getAddressById.mockResolvedValueOnce(address);

      const result = command.execute(params);
      await expect(result).rejects.toBeInstanceOf(NotFoundException);
      await expect(result).rejects.toThrow('Shipping address not found');
      expect(integration.getCartWithItemsAndShopById).not.toHaveBeenCalled();
      expect(orderRepository.createOrderGroup).not.toHaveBeenCalled();
    },
  );

  it('rejects an oversized saved cart quantity before writing orders', async () => {
    const { command, params, cart, orderRepository } = setup();
    cart.items[0].quantity = 1000;

    await expect(command.execute(params)).rejects.toThrow(
      'Quantity cannot exceed 999',
    );
    expect(orderRepository.createOrderGroup).not.toHaveBeenCalled();
  });

  it('rejects a suspended shop even if its subscription is valid', async () => {
    const { command, params, cart, orderRepository } = setup();
    cart.items[0].variant.product.shop.status = ShopStatusEnum.SUSPENDED;
    await expect(command.execute(params)).rejects.toThrow(
      'Selected product is not available',
    );
    expect(orderRepository.createOrderGroup).not.toHaveBeenCalled();
  });
});
