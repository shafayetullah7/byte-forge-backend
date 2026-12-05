import { BadRequestException } from '@nestjs/common';
import { lineTotalMinor, parseMoney } from '@/libs/cart/money.util';

// PostgreSQL numeric(12, 2), expressed in minor units.
const MAX_ORDER_AMOUNT = 999999999999n;

export function assertOrderAmount(amount: bigint): void {
  if (amount < 0n || amount > MAX_ORDER_AMOUNT) {
    throw new BadRequestException('Order total exceeds the supported amount');
  }
}

export function calculateShopTotals(
  items: { price: string; quantity: number }[],
  shippingRate = '0',
) {
  const subtotal = items.reduce(
    (sum, item) => sum + lineTotalMinor(item.price, item.quantity),
    0n,
  );
  const shipping = parseMoney(shippingRate);
  const tax = 0n;
  const total = subtotal + shipping + tax;
  assertOrderAmount(total);
  return { subtotal, shipping, tax, total };
}
