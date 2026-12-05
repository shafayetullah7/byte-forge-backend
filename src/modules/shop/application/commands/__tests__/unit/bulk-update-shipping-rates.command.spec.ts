import { BulkUpdateShippingRatesCommand } from '../../bulk-update-shipping-rates.command';

describe('BulkUpdateShippingRatesCommand', () => {
  function setup() {
    const tx = {};
    const repository = {
      assertDistrictsExist: jest.fn(),
      upsertBulk: jest.fn().mockResolvedValue([]),
    };
    const db = {
      transaction: jest.fn((callback: (value: typeof tx) => Promise<unknown>) =>
        callback(tx),
      ),
    };
    return {
      tx,
      repository,
      db,
      command: new BulkUpdateShippingRatesCommand(
        db as never,
        repository as never,
      ),
    };
  }

  it('rejects duplicate districts before opening a transaction', async () => {
    const { command, db } = setup();
    await expect(
      command.execute('shop', [
        { districtId: 'district', cost: '10' },
        { districtId: 'DISTRICT', cost: '20' },
      ]),
    ).rejects.toThrow('Duplicate shipping district');
    expect(db.transaction).not.toHaveBeenCalled();
  });

  it('validates districts before writing rates in the same transaction', async () => {
    const { command, repository, tx } = setup();
    const rates = [{ districtId: 'district', cost: '10.50' }];
    await command.execute('shop', rates);
    expect(repository.assertDistrictsExist).toHaveBeenCalledWith(
      ['district'],
      tx,
    );
    expect(repository.upsertBulk).toHaveBeenCalledWith('shop', rates, tx);
    expect(
      repository.assertDistrictsExist.mock.invocationCallOrder[0],
    ).toBeLessThan(repository.upsertBulk.mock.invocationCallOrder[0]);
  });
});
