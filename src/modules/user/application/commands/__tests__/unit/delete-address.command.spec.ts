import type { SQL } from 'drizzle-orm';
import { PgDialect } from 'drizzle-orm/pg-core';
import { DeleteAddressCommand } from '../../delete-address.command';
import { UserAddressRepository } from '../../../../repositories/user-address.repository';

describe('DeleteAddressCommand', () => {
  const addressId = 'address-id';
  const userId = 'owner-id';

  function setup(found: boolean, deleted = true) {
    const findOne = jest
      .fn()
      .mockResolvedValue(found ? { id: addressId } : null);
    const remove = jest
      .fn<Promise<boolean>, [SQL]>()
      .mockResolvedValue(deleted);
    const repository = {
      findOne,
      delete: remove,
    } as unknown as UserAddressRepository;
    return { command: new DeleteAddressCommand(repository), findOne, remove };
  }

  it('includes both address and owner in the deletion predicate', async () => {
    const { command, findOne, remove } = setup(true);

    await command.execute(addressId, userId);

    expect(findOne).toHaveBeenCalledWith({ id: addressId, userId });
    expect(remove).toHaveBeenCalledTimes(1);
    const [predicate] = remove.mock.calls[0];
    const query = new PgDialect().sqlToQuery(predicate);
    expect(query.sql).toContain('"user_addresses"."id"');
    expect(query.sql).toContain('"user_addresses"."user_id"');
    expect(query.params).toEqual([addressId, userId]);
  });

  it('does not delete an address not found for the owner', async () => {
    const { command, remove } = setup(false);

    await expect(command.execute(addressId, userId)).rejects.toMatchObject({
      statusCode: 404,
    });
    expect(remove).not.toHaveBeenCalled();
  });

  it('preserves the database error when deletion fails', async () => {
    const { command } = setup(true, false);

    await expect(command.execute(addressId, userId)).rejects.toMatchObject({
      statusCode: 500,
    });
  });
});
