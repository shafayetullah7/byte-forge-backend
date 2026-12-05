import { PaymentMethodEnum } from '@/_db/drizzle/enum/payment-method.enum';
import type { DrizzleTx } from '@/libs/db/types';
import { ActivatePaymentMethodCommand } from '../../commands/activate-payment-method.command';
import { DeactivatePaymentMethodCommand } from '../../commands/deactivate-payment-method.command';
import { PaymentQueryService } from '../../queries/payment.query';
import { UpdatePaymentMethodCommand } from '../../commands/update-payment-method.command';

describe('payment catalog transaction guards', () => {
  const tx = {} as DrizzleTx;
  const row = {
    id: 'method',
    key: PaymentMethodEnum.COD,
    displayName: 'Cash on delivery',
    logoId: 'logo',
    logoUrl: null,
    description: null,
    status: 'ACTIVE',
    createdAt: new Date(),
    updatedAt: new Date(),
  };

  function setup() {
    const repository = {
      lockCatalog: jest.fn(),
      findById: jest.fn().mockResolvedValue(row),
      findActiveByKey: jest.fn().mockResolvedValue(row),
      countActive: jest.fn().mockResolvedValue(1),
      setStatus: jest.fn(),
      update: jest.fn(),
    };
    const db = {
      transaction: (callback: (value: DrizzleTx) => Promise<unknown>) =>
        callback(tx),
    };
    return { repository, db };
  }

  it('checks the active count under the exclusive catalog lock', async () => {
    const { repository, db } = setup();
    const command = new DeactivatePaymentMethodCommand(
      repository as never,
      db as never,
    );
    await expect(command.execute(row.id)).rejects.toThrow(
      'Cannot deactivate the only active payment method',
    );
    expect(repository.lockCatalog).toHaveBeenCalledWith(tx);
    expect(repository.countActive).toHaveBeenCalledWith(tx);
    expect(repository.lockCatalog.mock.invocationCallOrder[0]).toBeLessThan(
      repository.countActive.mock.invocationCallOrder[0],
    );
    expect(repository.setStatus).not.toHaveBeenCalled();
  });

  it('returns an already active method without updating it', async () => {
    const { repository, db } = setup();
    const command = new ActivatePaymentMethodCommand(
      repository as never,
      db as never,
    );
    await expect(command.execute(row.id)).resolves.toMatchObject({
      status: 'ACTIVE',
    });
    expect(repository.setStatus).not.toHaveBeenCalled();
  });

  it('holds a shared catalog lock during checkout resolution', async () => {
    const { repository } = setup();
    const query = new PaymentQueryService(repository as never);
    await expect(query.resolveActivePaymentMethod(row.key, tx)).resolves.toBe(
      row,
    );
    expect(repository.lockCatalog).toHaveBeenCalledWith(tx, true);
    expect(repository.findActiveByKey).toHaveBeenCalledWith(row.key, tx);
  });

  it('avoids an empty update when the supplied logo is unchanged', async () => {
    const { repository, db } = setup();
    const logo = { applyLogoChange: jest.fn().mockResolvedValue(undefined) };
    const command = new UpdatePaymentMethodCommand(
      repository as never,
      logo as never,
      db as never,
    );
    await expect(
      command.execute(
        row.id,
        { logoId: row.logoId, description: undefined },
        'admin',
      ),
    ).resolves.toMatchObject({ logoId: row.logoId });
    expect(logo.applyLogoChange).toHaveBeenCalledWith(
      row.logoId,
      row.logoId,
      'admin',
      tx,
    );
    expect(repository.update).not.toHaveBeenCalled();
  });
});
