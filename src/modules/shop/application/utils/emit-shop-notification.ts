import { Logger } from '@nestjs/common';
import type { EventEmitter2 } from '@nestjs/event-emitter';
import type {
  NotificationEventNames,
  ShopVerificationDecidedEvent,
  ShopVerificationSubmittedEvent,
} from '@/libs/modules/events/events';

const logger = new Logger('ShopVerificationNotification');

export function emitShopNotification(
  emitter: EventEmitter2,
  name:
    | typeof NotificationEventNames.SHOP_VERIFICATION_SUBMITTED
    | typeof NotificationEventNames.SHOP_VERIFICATION_DECIDED,
  event: ShopVerificationSubmittedEvent | ShopVerificationDecidedEvent,
): void {
  try {
    emitter.emit(name, event);
  } catch {
    logger.error(
      `Verification notification failed after commit for shop ${event.payload.shopId}`,
    );
  }
}
