import { HttpStatus } from '@nestjs/common';
import { ErrorCode } from '@/libs/modules/response/dto/error.schema';
import { SellerShopProfileService } from '../../seller-shop-profile.service';

describe('SellerShopProfileService', () => {
  function setup(result: object | null) {
    const status = { execute: jest.fn().mockResolvedValue(result) };
    const details = { execute: jest.fn().mockResolvedValue(result) };
    const verification = { execute: jest.fn().mockResolvedValue(result) };
    const update = { execute: jest.fn().mockResolvedValue(result) };
    const i18n = { t: jest.fn().mockReturnValue('Localized error') };
    const service = new SellerShopProfileService(
      status as never,
      details as never,
      verification as never,
      update as never,
      i18n as never,
    );
    return { service, status, details, verification, update, i18n };
  }

  it('forwards successful results and original command arguments', async () => {
    const result = { id: 'shop' };
    const { service, status, details, verification, update, i18n } =
      setup(result);
    const dto = {} as never;
    await expect(service.getStatus('user')).resolves.toBe(result);
    await expect(service.getDetails('user', 'bn')).resolves.toBe(result);
    await expect(service.getVerification('user')).resolves.toBe(result);
    await expect(
      service.updateVerification('shop', dto, 'bn'),
    ).resolves.toBe(result);
    expect(status.execute).toHaveBeenCalledWith('user');
    expect(details.execute).toHaveBeenCalledWith('user', 'bn');
    expect(verification.execute).toHaveBeenCalledWith('user');
    expect(update.execute).toHaveBeenCalledWith('shop', dto, 'bn');
    expect(i18n.t).not.toHaveBeenCalled();
  });

  it('preserves the four missing-result error and localization policies', async () => {
    const { service, i18n } = setup(null);
    const expected = {
      statusCode: HttpStatus.NOT_FOUND,
      errorCode: ErrorCode.NOT_FOUND,
      message: 'Localized error',
    };
    await expect(service.getStatus('user')).rejects.toMatchObject(expected);
    await expect(service.getDetails('user', 'bn')).rejects.toMatchObject(
      expected,
    );
    await expect(service.getVerification('user')).rejects.toMatchObject(
      expected,
    );
    await expect(
      service.updateVerification('shop', {} as never, 'bn'),
    ).rejects.toMatchObject(expected);
    expect(i18n.t.mock.calls).toEqual([
      ['message.error.shopNotFound', { lang: 'en' }],
      ['message.error.shopNotFound', { lang: 'bn' }],
      ['message.error.shopNotFound', { lang: 'en' }],
      ['message.error.verificationNotFound', { lang: 'bn' }],
    ]);
  });

  it('does not replace an error from the verification command', async () => {
    const { service, update, i18n } = setup(null);
    const error = new Error('Verification update failed');
    update.execute.mockRejectedValueOnce(error);
    await expect(
      service.updateVerification('shop', {} as never, 'bn'),
    ).rejects.toBe(error);
    expect(i18n.t).not.toHaveBeenCalled();
  });
});
