import type { DrizzleTx } from '@/libs/db/types';
import type { TAuthorizedShop } from '@/libs/types';
import { OrderStatus } from '@/modules/order/domain/order-status';
import { CancelSellerOrderCommand } from '../../cancel-seller-order.command';
import { ShipSellerOrderCommand } from '../../ship-seller-order.command';
import { UpdateSellerOrderStatusCommand } from '../../update-seller-order-status.command';

describe('seller order mutation authorization', () => {
  const shop = { id: 'shop-a', ownerId: 'seller-a' } as TAuthorizedShop;
  const tx = {} as DrizzleTx;

  function setup() {
    const transaction = jest.fn(
      (run: (transaction: DrizzleTx) => Promise<unknown>) => run(tx),
    );
    const db = { transaction } as never;
    const repository = {
      getOrderByIdAndShopId: jest.fn().mockResolvedValue(undefined),
      save: jest.fn(),
      getShipmentByOrderId: jest.fn(),
      getSellerOrderDetail: jest.fn(),
      createShipment: jest.fn(),
      createOrderStatusHistory: jest.fn(),
    };
    const payment = { synchronize: jest.fn() };
    const inventory = {
      fulfillOrder: jest.fn(),
      releaseOrderReservation: jest.fn(),
    };
    const events = { emit: jest.fn() };
    const catalog = {} as never;
    const subscription = {
      execute: jest.fn().mockResolvedValue({ active: true }),
    };
    const i18n = {} as never;
    const cancel = new CancelSellerOrderCommand(
      db,
      repository as never,
      inventory as never,
      events as never,
      catalog,
      payment as never,
    );
    const ship = new ShipSellerOrderCommand(
      db,
      repository as never,
      inventory as never,
      events as never,
      catalog,
      subscription as never,
      i18n,
    );
    const update = new UpdateSellerOrderStatusCommand(
      db,
      repository as never,
      events as never,
      catalog,
      subscription as never,
      i18n,
      payment as never,
    );
    const commands = {
      cancel: (actor: string) =>
        cancel.execute(shop, 'foreign-order', actor, { reason: 'test' }, 'en'),
      ship: (actor: string) =>
        ship.execute(
          shop,
          'foreign-order',
          actor,
          { shippingMethod: 'CUSTOMER_PICKUP' },
          'en',
        ),
      update: (actor: string) =>
        update.execute(
          shop,
          'foreign-order',
          actor,
          { status: OrderStatus.CONFIRMED },
          'en',
        ),
    };
    return { transaction, repository, payment, inventory, events, commands };
  }

  const operations = ['cancel', 'ship', 'update'] as const;

  it.each(operations)(
    'rejects a mismatched actor before %s',
    async (operation) => {
      const { transaction, commands } = setup();
      await expect(commands[operation]('seller-b')).rejects.toMatchObject({
        status: 403,
      });
      expect(transaction).not.toHaveBeenCalled();
    },
  );

  it.each(operations)(
    'cannot %s an order outside the seller shop',
    async (operation) => {
      const { repository, payment, inventory, events, commands } = setup();
      await expect(commands[operation]('seller-a')).rejects.toMatchObject({
        status: 404,
      });
      expect(repository.getOrderByIdAndShopId).toHaveBeenCalledWith(
        'foreign-order',
        'shop-a',
        { tx, lock: true },
      );
      expect(repository.save).not.toHaveBeenCalled();
      expect(repository.getShipmentByOrderId).not.toHaveBeenCalled();
      expect(repository.getSellerOrderDetail).not.toHaveBeenCalled();
      expect(repository.createShipment).not.toHaveBeenCalled();
      expect(repository.createOrderStatusHistory).not.toHaveBeenCalled();
      expect(payment.synchronize).not.toHaveBeenCalled();
      expect(inventory.fulfillOrder).not.toHaveBeenCalled();
      expect(inventory.releaseOrderReservation).not.toHaveBeenCalled();
      expect(events.emit).not.toHaveBeenCalled();
    },
  );
});
