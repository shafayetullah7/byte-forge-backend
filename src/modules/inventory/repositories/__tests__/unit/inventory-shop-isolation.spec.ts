import { NotFoundException } from '@nestjs/common';
import type { SQL } from 'drizzle-orm';
import { PgDialect } from 'drizzle-orm/pg-core';
import { InventoryRepository } from '../../inventory.repository';
import {
  readInventoryForVariants,
  readInventoryMovementPage,
} from '../../inventory-read.queries';

describe('seller inventory shop isolation', () => {
  it('scopes variant inventory reads to the requested shop', async () => {
    const execute = jest.fn().mockResolvedValue([]);
    const where = jest
      .fn<{ execute: typeof execute }, [SQL]>()
      .mockReturnValue({ execute });
    const from = jest.fn().mockReturnValue({ where });
    const select = jest.fn().mockReturnValue({ from });
    const db = { client: { select } } as never;

    await readInventoryForVariants(db, 'seller-shop', ['variant']);

    const query = new PgDialect().sqlToQuery(where.mock.calls[0][0]);
    expect(query.sql).toContain('"inventory"."shop_id"');
    expect(query.params).toEqual(['seller-shop', 'variant']);
  });

  it('scopes both movement count and page to the requested shop', async () => {
    const execute = jest.fn().mockResolvedValue([]);
    const offset = jest.fn().mockReturnValue({ execute });
    const limit = jest.fn().mockReturnValue({ offset });
    const orderBy = jest.fn().mockReturnValue({ limit });
    const where = jest
      .fn<{ execute: typeof execute; orderBy: typeof orderBy }, [SQL]>()
      .mockReturnValue({ execute, orderBy });
    const from = jest.fn().mockReturnValue({ where });
    const select = jest.fn().mockReturnValue({ from });
    const db = { client: { select } } as never;

    await readInventoryMovementPage(
      db,
      'seller-shop',
      ['inventory'],
      {},
      1,
      20,
    );

    expect(where).toHaveBeenCalledTimes(2);
    for (const [condition] of where.mock.calls) {
      const query = new PgDialect().sqlToQuery(condition);
      expect(query.sql).toContain('"inventory_movements"."shop_id"');
      expect(query.params).toEqual(['seller-shop', 'inventory']);
    }
  });

  it('does not query movements for an empty inventory set', async () => {
    const select = jest.fn();
    const db = { client: { select } } as never;

    await expect(
      readInventoryMovementPage(db, 'seller-shop', [], {}, 1, 20),
    ).resolves.toEqual({ total: 0, movements: [] });
    expect(select).not.toHaveBeenCalled();
  });

  it('rejects an existing inventory row owned by another shop', async () => {
    const repository = new InventoryRepository({} as never);
    jest.spyOn(repository, 'acquireAdvisoryLock').mockResolvedValue(undefined);
    const execute = jest.fn().mockResolvedValue([{ shopId: 'other-shop' }]);
    const where = jest.fn().mockReturnValue({ execute });
    const from = jest.fn().mockReturnValue({ where });
    const select = jest.fn().mockReturnValue({ from });
    const insert = jest.fn();
    const tx = { select, insert } as never;

    await expect(
      repository.getOrCreateInventory('variant', 'seller-shop', tx),
    ).rejects.toBeInstanceOf(NotFoundException);
    expect(insert).not.toHaveBeenCalled();
  });
});
