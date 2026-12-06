import {
  NotificationEventNames,
  ShopVerificationSubmittedEvent,
} from '@/libs/modules/events/events';
import { emitShopNotification } from '../../emit-shop-notification';

describe('emitShopNotification', () => {
  const event = new ShopVerificationSubmittedEvent({
    shopId: 'shop',
    ownerId: 'owner',
  });

  it('emits the supplied event', () => {
    const emit = jest.fn();
    emitShopNotification(
      { emit } as never,
      NotificationEventNames.SHOP_VERIFICATION_SUBMITTED,
      event,
    );
    expect(emit).toHaveBeenCalledWith(
      NotificationEventNames.SHOP_VERIFICATION_SUBMITTED,
      event,
    );
  });

  it('does not fail a committed command if the emitter throws', () => {
    const emit = jest.fn(() => {
      throw new Error('emitter failure');
    });
    expect(() =>
      emitShopNotification(
        { emit } as never,
        NotificationEventNames.SHOP_VERIFICATION_SUBMITTED,
        event,
      ),
    ).not.toThrow();
  });
});
