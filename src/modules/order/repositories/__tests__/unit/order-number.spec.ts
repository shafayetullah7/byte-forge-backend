import type { DrizzleTx } from '@/libs/db/types';
import { OrderRepository } from '../../order.repository';

describe('OrderRepository order number allocation', () => {
  it.each([
    ['0', '0001'],
    ['42', '0043'],
    ['9999', '10000'],
    ['10000', '10001'],
  ])('increments numeric counter %s to %s', async (counter, expected) => {
    const read = jest.fn().mockResolvedValue([{ counter }]);
    const tx = {
      execute: jest.fn().mockResolvedValue(undefined),
      select: jest.fn().mockReturnValue({
        from: jest.fn().mockReturnValue({
          where: jest.fn().mockReturnValue({ execute: read }),
        }),
      }),
    };
    const repository = new OrderRepository({} as never);

    const number = await repository.nextOrderNumber({
      tx: tx as unknown as DrizzleTx,
    });

    expect(number).toMatch(new RegExp(`^BF-\\d{4}-\\d{2}-${expected}$`));
    expect(tx.execute.mock.invocationCallOrder[0]).toBeLessThan(
      tx.select.mock.invocationCallOrder[0],
    );
  });

  it('recovers an occupied number without replaying the outer transaction', async () => {
    const repository = new OrderRepository({} as never);
    jest
      .spyOn(repository, 'nextOrderNumber')
      .mockResolvedValue('BF-2026-12-9999');
    const execute = jest
      .fn()
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([
        { id: 'order', orderNumber: 'BF-2026-12-10000' },
      ]);
    const values = jest.fn().mockReturnValue({
      onConflictDoNothing: jest.fn().mockReturnValue({
        returning: jest.fn().mockReturnValue({ execute }),
      }),
    });
    const tx = { insert: jest.fn().mockReturnValue({ values }) } as never;
    const data = {
      userId: 'buyer',
      shopId: 'shop',
      total: '1.00',
      subtotal: '1.00',
    };
    const order = await repository.createNumberedOrder(data, { tx });
    expect(order.orderNumber).toBe('BF-2026-12-10000');
    expect(values).toHaveBeenNthCalledWith(1, {
      ...data,
      orderNumber: 'BF-2026-12-9999',
    });
    expect(values).toHaveBeenNthCalledWith(2, {
      ...data,
      orderNumber: 'BF-2026-12-10000',
    });
  });

  it('bounds repeated number collisions', async () => {
    const repository = new OrderRepository({} as never);
    jest
      .spyOn(repository, 'nextOrderNumber')
      .mockResolvedValue('BF-2026-12-0001');
    const execute = jest.fn().mockResolvedValue([]);
    const tx = {
      insert: jest.fn().mockReturnValue({
        values: jest.fn().mockReturnValue({
          onConflictDoNothing: jest.fn().mockReturnValue({
            returning: jest.fn().mockReturnValue({ execute }),
          }),
        }),
      }),
    } as never;
    await expect(
      repository.createNumberedOrder(
        { userId: 'buyer', shopId: 'shop', total: '1.00', subtotal: '1.00' },
        { tx },
      ),
    ).rejects.toThrow('Unable to allocate an order number');
    expect(execute).toHaveBeenCalledTimes(16);
  });
});
