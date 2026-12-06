import { orderItemsTable } from '@/_db/drizzle/schema/order';
import { OrderVariantReferenceQuery } from '../../../application/queries/order-variant-reference.query';

describe('OrderVariantReferenceQuery', () => {
  it.each([
    [[{ count: 1 }], true],
    [[{ count: 0 }], false],
    [[], false],
  ] as const)(
    'preserves the reference decision for %j',
    async (rows, expected) => {
      const where = jest.fn().mockResolvedValue(rows);
      const from = jest.fn().mockReturnValue({ where });
      const select = jest.fn().mockReturnValue({ from });
      const tx = { select };
      const query = new OrderVariantReferenceQuery();

      await expect(query.hasReferences('variant', tx as never)).resolves.toBe(
        expected,
      );
      expect(select).toHaveBeenCalledTimes(1);
      expect(from).toHaveBeenCalledWith(orderItemsTable);
      expect(where).toHaveBeenCalledTimes(1);
    },
  );
});
