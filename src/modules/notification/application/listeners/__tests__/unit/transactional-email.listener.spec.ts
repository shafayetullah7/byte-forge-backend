import { OrderPlacedEvent } from '@/libs/modules/events/events';
import { TransactionalEmailListener } from '../../transactional-email.listener';

describe('TransactionalEmailListener', () => {
  const recipient = { email: 'fixture@example.invalid', lang: 'en' };
  const orders = ['one', 'two', 'three'].map((id) => ({
    orderId: id,
    orderNumber: id,
    shopId: id,
    shopName: id,
    total: '1.00',
  }));
  const event = new OrderPlacedEvent({
    orderGroupId: 'group',
    buyerUserId: 'buyer',
    totalAmount: '3.00',
    orders: [...orders, orders[2]],
  });

  const createListener = () => {
    const recipients = {
      resolveBuyer: jest.fn().mockResolvedValue(recipient),
      resolveShopOwner: jest.fn().mockResolvedValue(recipient),
    };
    const mail = {
      sendOrderPlacedBuyer: jest.fn().mockResolvedValue(undefined),
      sendOrderPlacedSeller: jest.fn().mockResolvedValue(undefined),
    };
    const listener = new TransactionalEmailListener(
      recipients as never,
      mail as never,
    );
    return { listener, recipients, mail };
  };

  it('continues notifying sellers after buyer and seller failures', async () => {
    const { listener, mail } = createListener();
    mail.sendOrderPlacedBuyer.mockRejectedValueOnce(new Error('buyer failure'));
    mail.sendOrderPlacedSeller.mockRejectedValueOnce(
      new Error('seller failure'),
    );

    await expect(listener.handleOrderPlaced(event)).resolves.toBeUndefined();

    expect(mail.sendOrderPlacedSeller).toHaveBeenCalledTimes(3);
    expect(mail.sendOrderPlacedSeller).toHaveBeenLastCalledWith(
      recipient,
      orders[2],
    );
  });

  it('isolates recipient lookup errors and missing addresses', async () => {
    const { listener, recipients, mail } = createListener();
    recipients.resolveBuyer.mockRejectedValueOnce(new Error('lookup failure'));
    recipients.resolveShopOwner
      .mockResolvedValueOnce(null)
      .mockRejectedValueOnce(new Error('lookup failure'));

    await listener.handleOrderPlaced(event);

    expect(mail.sendOrderPlacedBuyer).not.toHaveBeenCalled();
    expect(mail.sendOrderPlacedSeller).toHaveBeenCalledTimes(1);
    expect(mail.sendOrderPlacedSeller).toHaveBeenCalledWith(
      recipient,
      orders[2],
    );
  });
});
