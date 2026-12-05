import { PaymentMethodEnum } from '@/_db/drizzle/enum/payment-method.enum';
import { checkoutGroupId } from '../../checkout-group-id';

describe('checkoutGroupId', () => {
  const params = {
    userId: 'buyer',
    cartId: 'cart',
    addressId: 'address',
    itemIds: ['item-1', 'item-2'],
    paymentMethod: PaymentMethodEnum.COD,
  };

  it('produces a deterministic UUIDv8 independent of item order and locale', () => {
    const id = checkoutGroupId(params);
    expect(id).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-8[0-9a-f]{3}-8[0-9a-f]{3}-[0-9a-f]{12}$/,
    );
    expect(
      checkoutGroupId({ ...params, itemIds: ['item-2', 'item-1'], lang: 'bn' }),
    ).toBe(id);
  });

  it('distinguishes changed checkout requests and buyers', () => {
    const id = checkoutGroupId(params);
    expect(checkoutGroupId({ ...params, notes: 'changed' })).not.toBe(id);
    expect(checkoutGroupId({ ...params, userId: 'other' })).not.toBe(id);
    expect(checkoutGroupId({ ...params, addressId: 'other' })).not.toBe(id);
    expect(checkoutGroupId({ ...params, itemIds: ['item-1'] })).not.toBe(id);
  });
});
