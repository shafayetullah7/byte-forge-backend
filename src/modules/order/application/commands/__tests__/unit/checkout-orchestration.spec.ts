import { ProductStatusEnum, ShopStatusEnum } from '@/_db/drizzle/enum';
import { PaymentMethodEnum } from '@/_db/drizzle/enum/payment-method.enum';
import { PlaceOrderCommand } from '../../place-order.command';
import { checkoutGroupId } from '../../../utils/checkout-group-id';
import { CalculatePriceBreakdownQuery } from '../../../queries/calculate-price-breakdown.query';

describe('checkout orchestration regression', () => {
  function setup() {
    const tx = {};
    const params = {
      cartId: 'cart',
      userId: 'buyer',
      addressId: 'address',
      itemIds: ['item-a', 'item-b'],
      paymentMethod: PaymentMethodEnum.COD,
    };
    const items = ['a', 'b'].map((key) => ({
      id: `item-${key}`,
      variantId: `variant-${key}`,
      quantity: 2,
      variant: {
        isActive: true,
        price: '0.29',
        product: {
          id: `product-${key}`,
          status: ProductStatusEnum.ACTIVE,
          shopId: `shop-${key}`,
          shop: {
            id: `shop-${key}`,
            status: ShopStatusEnum.ACTIVE,
            isVerified: true,
            translations: [{ locale: 'en', name: `Shop ${key}` }],
          },
        },
      },
    }));
    const cart = { id: 'cart', userId: 'buyer', items };
    const integration = {
      getCartById: jest.fn().mockResolvedValue(cart),
      getCartWithItemsAndShopById: jest.fn().mockResolvedValue(cart),
      getInventoryByVariantIds: jest.fn().mockResolvedValue([]),
      removeOrderedItems: jest.fn().mockResolvedValue(undefined),
    };
    const address = {
      findById: jest.fn().mockResolvedValue({
        userId: 'buyer',
        districtId: 'district',
      }),
    };
    const groupId = checkoutGroupId(params);
    const repository = {
      findCheckoutGroup: jest.fn().mockResolvedValue(undefined),
      getShopShippingRatesForDistrict: jest.fn().mockResolvedValue([
        { shopId: 'shop-a', cost: '1.01' },
        { shopId: 'shop-b', cost: '2.03' },
      ]),
      getDistrictTranslatedName: jest.fn().mockResolvedValue('District'),
      createOrderGroup: jest.fn().mockResolvedValue({ id: groupId }),
      nextOrderNumber: jest
        .fn()
        .mockResolvedValueOnce('BF-2026-12-0001')
        .mockResolvedValueOnce('BF-2026-12-0002'),
      createOrder: jest
        .fn()
        .mockResolvedValueOnce({
          id: 'order-a',
          orderNumber: 'BF-2026-12-0001',
        })
        .mockResolvedValueOnce({
          id: 'order-b',
          orderNumber: 'BF-2026-12-0002',
        }),
      createOrderItems: jest.fn(),
      createOrderAddress: jest.fn(),
      createOrderStatusHistory: jest.fn(),
      updateOrderGroup: jest.fn(),
    };
    const inventory = {
      lockOrderVariants: jest.fn(),
      reserveForOrder: jest.fn(),
    };
    const events = { emit: jest.fn() };
    const committed = jest.fn();
    const db = {
      transaction: async (callback: (value: typeof tx) => Promise<unknown>) => {
        const result = await callback(tx);
        committed();
        return result;
      },
    };
    const payment = {
      resolveActivePaymentMethod: jest.fn().mockResolvedValue({
        key: PaymentMethodEnum.COD,
        id: 'cod',
        displayName: 'Cash on delivery',
      }),
    };
    const orderPayments = { createPending: jest.fn() };
    const command = new PlaceOrderCommand(
      integration as never,
      address as never,
      repository as never,
      db as never,
      payment as never,
      inventory as never,
      events as never,
      {
        executeMany: jest.fn().mockResolvedValue(
          new Map([
            ['shop-a', { active: true }],
            ['shop-b', { active: true }],
          ]),
        ),
      } as never,
      {} as never,
      orderPayments as never,
    );
    const preview = new CalculatePriceBreakdownQuery(
      integration as never,
      address as never,
      repository as never,
    );
    return {
      command,
      preview,
      params,
      tx,
      groupId,
      repository,
      integration,
      inventory,
      events,
      committed,
      payment,
      orderPayments,
      address,
    };
  }

  it('persists the same totals as the multi-shop preview', async () => {
    const s = setup();
    const preview = await s.preview.executeByCartId(
      s.params.cartId,
      s.params.addressId,
      s.params.itemIds,
    );
    const result = await s.command.execute(s.params);

    expect(result.totalAmount).toBe('4.20');
    expect(result.totalAmount).toBe(preview.total);
    expect(result.orders.map((order) => order.total)).toEqual(['1.59', '2.61']);
    expect(s.repository.updateOrderGroup).toHaveBeenCalledWith(
      s.groupId,
      { totalAmount: '4.20' },
      { tx: s.tx },
    );
    expect(s.inventory.lockOrderVariants).toHaveBeenCalledWith(
      ['variant-a', 'variant-b'],
      s.tx,
    );
    expect(s.inventory.reserveForOrder).toHaveBeenCalledTimes(2);
    expect(s.orderPayments.createPending).toHaveBeenNthCalledWith(
      1,
      'order-a',
      '1.59',
      PaymentMethodEnum.COD,
      s.tx,
    );
    expect(s.orderPayments.createPending).toHaveBeenNthCalledWith(
      2,
      'order-b',
      '2.61',
      PaymentMethodEnum.COD,
      s.tx,
    );
    expect(s.integration.removeOrderedItems).toHaveBeenCalledWith(
      s.params.itemIds,
      { tx: s.tx },
    );
    expect(s.committed.mock.invocationCallOrder[0]).toBeLessThan(
      s.events.emit.mock.invocationCallOrder[0],
    );
  });

  it('replays a committed group without payment validation or new writes', async () => {
    const s = setup();
    s.repository.findCheckoutGroup.mockResolvedValueOnce({
      id: s.groupId,
      totalAmount: '1.59',
      orders: [
        {
          id: 'order-a',
          orderNumber: 'BF-2026-12-0001',
          shopId: 'shop-a',
          total: '1.59',
          items: [{ id: 'line' }],
          shop: { translations: [{ locale: 'en', name: 'Shop a' }] },
        },
      ],
    });

    const result = await s.command.execute(s.params);

    expect(result.orderGroupId).toBe(s.groupId);
    expect(result.totalAmount).toBe('1.59');
    expect(result.orders[0].shopName).toBe('Shop a');
    expect(s.payment.resolveActivePaymentMethod).not.toHaveBeenCalled();
    expect(s.address.findById).not.toHaveBeenCalled();
    expect(s.repository.createOrderGroup).not.toHaveBeenCalled();
    expect(s.orderPayments.createPending).not.toHaveBeenCalled();
    expect(s.inventory.reserveForOrder).not.toHaveBeenCalled();
    expect(s.integration.removeOrderedItems).not.toHaveBeenCalled();
    expect(s.events.emit).not.toHaveBeenCalled();
  });

  it('propagates a failed reservation without completing checkout', async () => {
    const s = setup();
    s.inventory.reserveForOrder
      .mockResolvedValueOnce(undefined)
      .mockRejectedValueOnce(new Error('Stock changed'));

    await expect(s.command.execute(s.params)).rejects.toThrow('Stock changed');

    expect(s.committed).not.toHaveBeenCalled();
    expect(s.repository.updateOrderGroup).not.toHaveBeenCalled();
    expect(s.integration.removeOrderedItems).not.toHaveBeenCalled();
    expect(s.events.emit).not.toHaveBeenCalled();
  });

  it('returns successful checkout when post-commit notification fails', async () => {
    const s = setup();
    s.events.emit.mockImplementationOnce(() => {
      throw new Error('Notification unavailable');
    });

    await expect(s.command.execute(s.params)).resolves.toMatchObject({
      orderGroupId: s.groupId,
      totalAmount: '4.20',
    });
    expect(s.committed).toHaveBeenCalledTimes(1);
  });

  it('rejects another buyer’s saved address in preview', async () => {
    const s = setup();
    s.address.findById.mockResolvedValueOnce({
      userId: 'another-buyer',
      districtId: 'district',
    });
    await expect(
      s.preview.executeByCartId(
        s.params.cartId,
        s.params.addressId,
        s.params.itemIds,
      ),
    ).rejects.toThrow('Shipping address not found');
    expect(s.repository.getShopShippingRatesForDistrict).not.toHaveBeenCalled();
  });

  it('reads the shipping address under the order transaction lock', async () => {
    const s = setup();
    await s.command.execute(s.params);
    expect(s.address.findById).toHaveBeenCalledWith(s.params.addressId, {
      tx: s.tx,
      lock: true,
    });
  });
});
