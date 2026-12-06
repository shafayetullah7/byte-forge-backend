import { AddressTypeEnum } from '@/_db/drizzle/enum';
import { DrizzleService } from '@/_db/drizzle/drizzle.service';
import { UserAddressRepository } from '../../../repositories/user-address.repository';
import { UpdateAddressCommand } from '../../commands/update-address.command';

describe('UpdateAddressCommand default address changes', () => {
  function setup() {
    const tx = {};
    const existing = {
      id: 'address',
      userId: 'owner',
      type: 'shipping',
      isDefault: true,
    };
    const lockOwner = jest.fn().mockResolvedValue(undefined);
    const findOne = jest.fn().mockResolvedValue(existing);
    const update = jest.fn().mockResolvedValue([existing]);
    const db = {
      transaction: (callback: (value: typeof tx) => Promise<unknown>) =>
        callback(tx),
    } as unknown as DrizzleService;
    const repository = {
      lockOwner,
      findOne,
      update,
    } as unknown as UserAddressRepository;
    const command = new UpdateAddressCommand(repository, db);
    return { command, tx, lockOwner, findOne, update };
  }

  it('locks the owner before reading or mutating the address', async () => {
    const { command, tx, lockOwner, findOne, update } = setup();

    await command.execute('address', 'owner', { isDefault: true });

    expect(lockOwner).toHaveBeenCalledWith('owner', tx);
    expect(findOne).toHaveBeenCalledWith(
      { id: 'address', userId: 'owner' },
      { tx, lock: true },
    );
    expect(lockOwner.mock.invocationCallOrder[0]).toBeLessThan(
      findOne.mock.invocationCallOrder[0],
    );
    expect(update).toHaveBeenCalledTimes(2);
  });

  it('returns the existing owned address without writing an empty patch', async () => {
    const { command, findOne, update } = setup();

    await expect(command.execute('address', 'owner', {})).resolves.toEqual(
      expect.objectContaining({ id: 'address', userId: 'owner' }),
    );
    expect(update).not.toHaveBeenCalled();

    findOne.mockResolvedValueOnce(null);
    await expect(command.execute('address', 'other', {})).rejects.toMatchObject(
      { statusCode: 404 },
    );
    expect(update).not.toHaveBeenCalled();
  });

  it('clears the target type when moving an existing default address', async () => {
    const { command, tx, update } = setup();

    await command.execute('address', 'owner', {
      type: AddressTypeEnum.BILLING,
    });

    expect(update).toHaveBeenNthCalledWith(
      1,
      { isDefault: false },
      { userId: 'owner', type: AddressTypeEnum.BILLING, isDefault: true },
      tx,
    );
    expect(update).toHaveBeenNthCalledWith(
      2,
      { type: AddressTypeEnum.BILLING },
      { id: 'address', userId: 'owner' },
      tx,
    );
  });

  it('does not clear other defaults when explicitly unsetting the flag', async () => {
    const { command, tx, update } = setup();

    await command.execute('address', 'owner', {
      type: AddressTypeEnum.BILLING,
      isDefault: false,
    });

    expect(update).toHaveBeenCalledTimes(1);
    expect(update).toHaveBeenCalledWith(
      { type: AddressTypeEnum.BILLING, isDefault: false },
      { id: 'address', userId: 'owner' },
      tx,
    );
  });
});
