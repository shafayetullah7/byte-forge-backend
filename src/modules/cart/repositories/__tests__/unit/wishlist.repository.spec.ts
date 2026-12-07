import { ProductStatusEnum, ShopStatusEnum } from '@/_db/drizzle/enum';
import { NotFoundException } from '@nestjs/common';
import { WishlistRepository } from '../../wishlist.repository';

describe('WishlistRepository', () => {
  const wishlist = { id: 'wishlist', userId: 'user' };
  const item = { id: 'item', variantId: 'variant' };

  function setup() {
    const lock = jest.fn().mockResolvedValue([wishlist]);
    const where = jest.fn().mockReturnValue({ for: lock });
    const conflict = jest.fn().mockReturnValue({
      returning: jest.fn().mockResolvedValue([]),
    });
    const tx = {
      select: jest.fn().mockReturnValue({
        from: jest.fn().mockReturnValue({ where }),
      }),
      query: {
        productVariantsTable: {
          findFirst: jest.fn().mockResolvedValue({
            isActive: true,
            product: {
              status: ProductStatusEnum.ACTIVE,
              shop: { status: ShopStatusEnum.ACTIVE },
            },
          }),
        },
        wishlistItemsTable: {
          findFirst: jest.fn().mockResolvedValue(item),
        },
      },
      insert: jest.fn().mockReturnValue({
        values: jest.fn().mockReturnValue({ onConflictDoNothing: conflict }),
      }),
      delete: jest.fn().mockReturnValue({
        where: jest.fn().mockReturnValue({
          returning: jest.fn().mockResolvedValue([item]),
        }),
      }),
    };
    const client = {
      select: jest.fn().mockReturnValue({
        from: jest.fn().mockReturnValue({
          where: jest.fn().mockResolvedValue([]),
        }),
      }),
      query: {
        wishlistItemsTable: {
          findMany: jest.fn().mockResolvedValue([]),
          findFirst: jest.fn().mockResolvedValue(undefined),
        },
      },
      insert: jest.fn(),
    };
    const db = {
      client,
      getExecutor: jest.fn((executor?: typeof tx) => executor ?? client),
      transaction: jest.fn(
        (callback: (executor: typeof tx) => Promise<unknown>) => callback(tx),
      ),
    };
    const repository = new WishlistRepository(db as never);
    return { repository, tx, client, db, lock };
  }

  it('does not create a wishlist when listing or checking an empty one', async () => {
    const { repository, client, db } = setup();

    await expect(repository.listItems('user')).resolves.toEqual([]);
    await expect(repository.hasItem('user', 'variant')).resolves.toBe(false);
    expect(client.query.wishlistItemsTable.findMany).toHaveBeenCalledTimes(1);
    expect(client.query.wishlistItemsTable.findFirst).toHaveBeenCalledTimes(1);
    expect(client.insert).not.toHaveBeenCalled();
    expect(db.transaction).not.toHaveBeenCalled();
  });

  it('returns the existing item on a duplicate add under the wishlist lock', async () => {
    const { repository, tx, lock } = setup();

    await expect(repository.addItem('user', 'variant')).resolves.toEqual(item);
    expect(lock).toHaveBeenCalledWith('update');
    expect(lock.mock.invocationCallOrder[0]).toBeLessThan(
      tx.insert.mock.invocationCallOrder[0],
    );
    expect(tx.query.wishlistItemsTable.findFirst).toHaveBeenCalledTimes(1);
  });

  it.each([
    null,
    { isActive: false },
    { isActive: true, product: { status: ProductStatusEnum.DRAFT } },
    { isActive: true, product: { status: ProductStatusEnum.ARCHIVED } },
    {
      isActive: true,
      product: {
        status: ProductStatusEnum.ACTIVE,
        shop: { status: ShopStatusEnum.SUSPENDED },
      },
    },
  ])(
    'conceals unavailable variants before inserting a wishlist item',
    async (variant) => {
      const { repository, tx } = setup();
      tx.query.productVariantsTable.findFirst.mockResolvedValueOnce(variant);

      await expect(repository.addItem('user', 'variant')).rejects.toThrow(
        NotFoundException,
      );
      expect(tx.insert).not.toHaveBeenCalled();
    },
  );

  it('does not create a wishlist when removing from an empty one', async () => {
    const { repository, tx, lock } = setup();
    lock.mockResolvedValueOnce([]);

    await expect(repository.removeItem('user', 'variant')).resolves.toEqual([]);
    expect(tx.insert).not.toHaveBeenCalled();
    expect(tx.delete).not.toHaveBeenCalled();
  });

  it('locks the wishlist before removing an item', async () => {
    const { repository, tx, lock } = setup();

    await expect(repository.removeItem('user', 'variant')).resolves.toEqual([
      item,
    ]);
    expect(lock.mock.invocationCallOrder[0]).toBeLessThan(
      tx.delete.mock.invocationCallOrder[0],
    );
  });
});
