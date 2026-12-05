import { PaymentStatusEnum, type TPaymentStatus } from '@/_db/drizzle/enum';
import {
  PaymentMethodEnum,
  type TPaymentMethod,
} from '@/_db/drizzle/enum/payment-method.enum';
import type { DrizzleTx } from '@/libs/db/types';
import { Payment } from '../../../domain/payment.entity';
import { OrderPaymentService } from '../../order-payment.service';

describe('OrderPaymentService', () => {
  const tx = {} as DrizzleTx;
  const order = {
    id: 'order',
    total: '25.10',
    paymentMethod: PaymentMethodEnum.COD,
    paymentStatus: PaymentStatusEnum.PENDING,
  };

  function payment(
    status: TPaymentStatus = PaymentStatusEnum.PENDING,
    method: TPaymentMethod = PaymentMethodEnum.COD,
  ) {
    return new Payment({
      id: 'payment',
      orderId: order.id,
      amount: order.total,
      currency: 'BDT',
      method,
      status,
      transactionId: null,
      paidAt: null,
      createdAt: new Date(),
      updatedAt: new Date(),
    });
  }

  function setup(existing: Payment | null = null) {
    const repository = {
      findByOrderId: jest.fn().mockResolvedValue(existing),
      create: jest.fn().mockResolvedValue(payment()),
      update: jest.fn().mockResolvedValue(undefined),
    };
    return {
      repository,
      service: new OrderPaymentService(repository as never),
    };
  }

  it('creates a pending payment in the order transaction', async () => {
    const { service, repository } = setup();
    await service.createPending(order.id, order.total, order.paymentMethod, tx);
    expect(repository.create).toHaveBeenCalledWith(
      {
        orderId: order.id,
        amount: order.total,
        method: order.paymentMethod,
        currency: 'BDT',
        status: PaymentStatusEnum.PENDING,
      },
      tx,
    );
  });

  it('does not recreate a matching payment', async () => {
    const { service, repository } = setup(payment());
    await service.createPending(order.id, '25.1', order.paymentMethod, tx);
    expect(repository.create).not.toHaveBeenCalled();
  });

  it('rejects a mismatched amount before creating or updating', async () => {
    const { service, repository } = setup(payment());
    await expect(
      service.createPending(order.id, '25.11', order.paymentMethod, tx),
    ).rejects.toThrow('Order payment record is inconsistent');
    expect(repository.create).not.toHaveBeenCalled();
    expect(repository.update).not.toHaveBeenCalled();
  });

  it('records COD collection and paidAt in the same transaction', async () => {
    const existing = payment();
    const { service, repository } = setup(existing);
    await expect(
      service.synchronize(order, order.paymentStatus, 'complete', tx),
    ).resolves.toBe(PaymentStatusEnum.COMPLETED);
    expect(existing.status).toBe(PaymentStatusEnum.COMPLETED);
    expect(existing.paidAt).toBeInstanceOf(Date);
    expect(repository.update).toHaveBeenCalledWith(existing, tx);
  });

  it('marks an unpaid cancellation failed without claiming a refund', async () => {
    const existing = payment();
    const { service, repository } = setup(existing);
    await expect(
      service.synchronize(order, order.paymentStatus, 'cancel', tx),
    ).resolves.toBe(PaymentStatusEnum.FAILED);
    expect(existing.paidAt).toBeNull();
    expect(repository.update).toHaveBeenCalledWith(existing, tx);
  });

  it('creates a record for a legacy unpaid COD order on settlement', async () => {
    const { service, repository } = setup();
    await expect(
      service.synchronize(order, order.paymentStatus, 'complete', tx),
    ).resolves.toBe(PaymentStatusEnum.COMPLETED);
    expect(repository.create).toHaveBeenCalledTimes(1);
    expect(repository.update).toHaveBeenCalledTimes(1);
  });

  it('rejects paid cancellation without a real refund', async () => {
    const { service, repository } = setup(
      payment(PaymentStatusEnum.COMPLETED),
    );
    await expect(
      service.synchronize(order, PaymentStatusEnum.COMPLETED, 'cancel', tx),
    ).rejects.toThrow('Payment must be resolved before cancellation');
    expect(repository.update).not.toHaveBeenCalled();
  });

  it('preserves refunded status without issuing another refund', async () => {
    const { service, repository } = setup(
      payment(PaymentStatusEnum.REFUNDED),
    );
    await expect(
      service.synchronize(order, PaymentStatusEnum.REFUNDED, 'cancel', tx),
    ).resolves.toBe(PaymentStatusEnum.REFUNDED);
    expect(repository.update).not.toHaveBeenCalled();
  });

  it('does not collect an online payment locally', async () => {
    const { service, repository } = setup(
      payment(PaymentStatusEnum.PENDING, PaymentMethodEnum.CARD),
    );
    await expect(
      service.synchronize(
        { ...order, paymentMethod: PaymentMethodEnum.CARD },
        PaymentStatusEnum.PENDING,
        'complete',
        tx,
      ),
    ).rejects.toThrow('Payment must be collected before completion');
    expect(repository.update).not.toHaveBeenCalled();
  });
});
