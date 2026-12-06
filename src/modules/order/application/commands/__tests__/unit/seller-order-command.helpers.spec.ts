import { HttpStatus } from '@nestjs/common';
import { CustomException } from '@/libs/exceptions/custom.exception';
import { ErrorCode } from '@/libs/modules/response/dto/error.schema';
import { SubscriptionStatus } from '@/modules/subscription/domain/subscription-status';
import { CheckSellerSubscriptionQuery } from '@/modules/subscription/application/queries/check-seller-subscription.query';
import {
  assertSellerSubscriptionAllowsFulfillment,
  requireLockedSellerOrder,
} from '../../seller-order-command.helpers';

describe('assertSellerSubscriptionAllowsFulfillment', () => {
  const shopId = 'shop-1';
  const lang = 'en';

  it('blocks fulfillment when subscription is inactive', async () => {
    const checkSellerSubscription = {
      execute: jest.fn().mockResolvedValue({
        active: false,
        status: SubscriptionStatus.EXPIRED,
        currentPeriodEnd: new Date('2026-01-01T00:00:00.000Z'),
        billingProvider: 'COUPON',
      }),
    } as unknown as CheckSellerSubscriptionQuery;
    const i18n = {
      t: jest.fn().mockReturnValue('Subscription required for fulfillment'),
    };

    await expect(
      assertSellerSubscriptionAllowsFulfillment(
        checkSellerSubscription,
        shopId,
        lang,
        i18n as never,
      ),
    ).rejects.toMatchObject({
      statusCode: HttpStatus.FORBIDDEN,
      errorCode: ErrorCode.SUBSCRIPTION_REQUIRED,
    } satisfies Partial<CustomException>);
  });

  it('checks entitlement using the active mutation transaction', async () => {
    const execute = jest.fn().mockResolvedValue({ active: true });
    const tx = {} as never;
    await assertSellerSubscriptionAllowsFulfillment(
      { execute } as never,
      shopId,
      lang,
      {} as never,
      tx,
    );
    expect(execute).toHaveBeenCalledWith(shopId, expect.any(Date), tx);
  });
});

describe('requireLockedSellerOrder', () => {
  const tx = {} as never;
  const updatedAt = new Date('2026-01-01T00:00:00Z');

  it('returns the owned order using the transaction write lock', async () => {
    const order = { updatedAt };
    const getOrderByIdAndShopId = jest.fn().mockResolvedValue(order);
    await expect(
      requireLockedSellerOrder(
        { getOrderByIdAndShopId } as never,
        'order',
        'shop',
        updatedAt.toISOString(),
        tx,
      ),
    ).resolves.toBe(order);
    expect(getOrderByIdAndShopId).toHaveBeenCalledWith('order', 'shop', {
      tx,
      lock: true,
    });
  });

  it('rejects missing orders before checking their timestamp', async () => {
    const repository = {
      getOrderByIdAndShopId: jest.fn().mockResolvedValue(null),
    };
    await expect(
      requireLockedSellerOrder(
        repository as never,
        'order',
        'shop',
        'invalid',
        tx,
      ),
    ).rejects.toMatchObject({ message: 'Order not found', status: 404 });
  });

  it.each(['invalid', '2025-12-31T00:00:00Z'])(
    'rejects stale or invalid versions: %s',
    async (expected) => {
      const repository = {
        getOrderByIdAndShopId: jest.fn().mockResolvedValue({ updatedAt }),
      };
      await expect(
        requireLockedSellerOrder(
          repository as never,
          'order',
          'shop',
          expected,
          tx,
        ),
      ).rejects.toMatchObject({
        message: 'Order was modified elsewhere. Refresh and try again.',
        status: 409,
      });
    },
  );
});
