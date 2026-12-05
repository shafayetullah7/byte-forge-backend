import { ConflictException, Injectable } from '@nestjs/common';
import { PaymentStatusEnum, type TPaymentStatus } from '@/_db/drizzle/enum';
import {
  PaymentMethodEnum,
  type TPaymentMethod,
} from '@/_db/drizzle/enum/payment-method.enum';
import { parseMoney } from '@/libs/cart/money.util';
import type { DrizzleTx } from '@/libs/db/types';
import type { Payment } from '../domain/payment.entity';
import { PaymentRepository } from '../repositories/payment.repository';

type OrderPaymentSnapshot = {
  id: string;
  total: string;
  paymentMethod: string | null;
  paymentStatus: string;
};

/** Called within the order transaction, with its order row locked for updates. */
@Injectable()
export class OrderPaymentService {
  constructor(private readonly repository: PaymentRepository) {}

  async createPending(
    orderId: string,
    amount: string,
    method: TPaymentMethod,
    tx: DrizzleTx,
  ): Promise<void> {
    const existing = await this.repository.findByOrderId(orderId, tx);
    if (existing) {
      this.assertMatches(existing, amount, method, PaymentStatusEnum.PENDING);
      return;
    }
    await this.repository.create(
      {
        orderId,
        amount,
        method,
        currency: 'BDT',
        status: PaymentStatusEnum.PENDING,
      },
      tx,
    );
  }

  async synchronize(
    order: OrderPaymentSnapshot,
    previousStatus: string,
    action: 'complete' | 'cancel',
    tx: DrizzleTx,
  ): Promise<string> {
    const method = Object.values(PaymentMethodEnum).find(
      (value) => value === order.paymentMethod,
    );
    const previous = Object.values(PaymentStatusEnum).find(
      (value) => value === previousStatus,
    );
    if (!previous) {
      throw new ConflictException('Invalid order payment status');
    }

    let payment = await this.repository.findByOrderId(order.id, tx);
    if (!method) {
      if (payment) {
        throw new ConflictException('Order payment record is inconsistent');
      }
      return order.paymentStatus;
    }
    if (payment) {
      this.assertMatches(payment, order.total, method, previous);
    }

    const unpaid =
      previous === PaymentStatusEnum.PENDING ||
      previous === PaymentStatusEnum.PROCESSING;
    if (
      action === 'cancel' &&
      (previous === PaymentStatusEnum.COMPLETED ||
        previous === PaymentStatusEnum.PARTIALLY_REFUNDED ||
        (method !== PaymentMethodEnum.COD &&
          previous === PaymentStatusEnum.PROCESSING))
    ) {
      throw new ConflictException(
        'Payment must be resolved before cancellation',
      );
    }
    if (
      action === 'complete' &&
      previous !== PaymentStatusEnum.COMPLETED &&
      !(method === PaymentMethodEnum.COD && unpaid)
    ) {
      throw new ConflictException(
        'Payment must be collected before completion',
      );
    }
    const next =
      action === 'cancel' && unpaid
        ? PaymentStatusEnum.FAILED
        : action === 'complete' && method === PaymentMethodEnum.COD && unpaid
          ? PaymentStatusEnum.COMPLETED
          : previous;

    if (next === previous) return previous;

    // Legacy unpaid orders can acquire a record on their first transition.
    // Do not fabricate payment or refund history for already settled orders.
    payment ??= await this.repository.create(
      {
        orderId: order.id,
        amount: order.total,
        method,
        currency: 'BDT',
        status: previous,
      },
      tx,
    );

    if (next === PaymentStatusEnum.COMPLETED) {
      payment.markCodCollected();
    } else {
      payment.markFailed();
    }
    await this.repository.update(payment, tx);
    return next;
  }

  private assertMatches(
    payment: Payment,
    amount: string,
    method: TPaymentMethod,
    status: TPaymentStatus,
  ): void {
    if (
      parseMoney(payment.amount) !== parseMoney(amount) ||
      payment.currency !== 'BDT' ||
      payment.method !== method ||
      payment.status !== status
    ) {
      throw new ConflictException('Order payment record is inconsistent');
    }
  }
}
