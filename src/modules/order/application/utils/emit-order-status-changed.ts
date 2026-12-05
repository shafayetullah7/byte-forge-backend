import { Logger } from '@nestjs/common';
import type { EventEmitter2 } from '@nestjs/event-emitter';
import {
  NotificationEventNames,
  type OrderStatusChangedEvent,
} from '@/libs/modules/events/events';

const logger = new Logger('OrderStatusNotification');

/** A committed order mutation must not appear to fail because of notification. */
export function emitOrderStatusChanged(
  emitter: EventEmitter2,
  event: OrderStatusChangedEvent,
): void {
  try {
    emitter.emit(NotificationEventNames.ORDER_STATUS_CHANGED, event);
  } catch (error) {
    logger.error(
      'Order status notification failed after commit',
      error instanceof Error ? error.stack : undefined,
    );
  }
}
