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
});
