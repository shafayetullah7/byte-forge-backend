import { formatMoney } from '@/libs/cart/money.util';
import {
  assertOrderAmount,
  calculateShopTotals,
} from '../../calculate-shop-totals';

describe('calculateShopTotals', () => {
  it('calculates exact subtotal, shipping and total', () => {
    const totals = calculateShopTotals(
      [
        { price: '0.29', quantity: 7 },
        { price: '12.15', quantity: 3 },
      ],
      '4.52',
    );
    expect(formatMoney(totals.subtotal)).toBe('38.48');
    expect(formatMoney(totals.shipping)).toBe('4.52');
    expect(formatMoney(totals.total)).toBe('43.00');
  });

  it('preserves zero shipping and tax defaults', () => {
    expect(calculateShopTotals([{ price: '1.01', quantity: 2 }])).toEqual({
      subtotal: 202n,
      shipping: 0n,
      tax: 0n,
      total: 202n,
    });
  });

  it('rejects totals outside the database precision', () => {
    expect(() => assertOrderAmount(1000000000000n)).toThrow(
      'Order total exceeds the supported amount',
    );
  });
});
