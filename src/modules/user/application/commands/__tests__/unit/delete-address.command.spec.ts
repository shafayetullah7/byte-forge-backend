import type { SQL } from 'drizzle-orm';
import { PgDialect } from 'drizzle-orm/pg-core';
import type { DrizzleTx } from '@/libs/db/types';
import { DeleteAddressCommand } from '../../delete-address.command';
import type { UserAddressRepository } from '../../../../repositories/user-address.repository';
import type { DrizzleService } from '@/_db/drizzle/drizzle.service';

describe('DeleteAddressCommand', () => {
  const addressId = 'address-id';
  const userId = 'owner-id';

  function setup(deleted: boolean) {
    const tx = {} as DrizzleTx;
    const lockOwner = jest.fn().mockResolvedValue(undefined);
    const remove = jest
      .fn<Promise<boolean>, [SQL, DrizzleTx]>()
      .mockResolvedValue(deleted);
    const repository = {
      lockOwner,
      delete: remove,
    } as unknown as UserAddressRepository;
    const db = {
      transaction: (callback: (value: DrizzleTx) => Promise<unknown>) =>
        callback(tx),
    } as unknown as DrizzleService;
    return {
      command: new DeleteAddressCommand(repository, db),
      lockOwner,
      remove,
      tx,
    };
  }

  it('locks the owner and deletes using both IDs in the same transaction', async () => {
    const { command, lockOwner, remove, tx } = setup(true);

    await command.execute(addressId, userId);

    expect(lockOwner).toHaveBeenCalledWith(userId, tx);
    expect(remove).toHaveBeenCalledTimes(1);
    expect(lockOwner.mock.invocationCallOrder[0]).toBeLessThan(
      remove.mock.invocationCallOrder[0],
    );
    const [predicate, transaction] = remove.mock.calls[0];
    const query = new PgDialect().sqlToQuery(predicate);
    expect(query.sql).toContain('"user_addresses"."id"');
    expect(query.sql).toContain('"user_addresses"."user_id"');
    expect(query.params).toEqual([addressId, userId]);
    expect(transaction).toBe(tx);
  });

  it('returns not found if the owner-scoped delete affects no row', async () => {
    const { command } = setup(false);

    await expect(command.execute(addressId, userId)).rejects.toMatchObject({
      statusCode: 404,
    });
  });

  it('propagates database failures', async () => {
    const { command, remove } = setup(true);
    remove.mockRejectedValueOnce(new Error('database failure'));

    await expect(command.execute(addressId, userId)).rejects.toThrow(
      'database failure',
    );
  });
});
