import { parseMoney } from '@/libs/cart/money.util';

export function isShippingCost(value: string): boolean {
  try {
    return parseMoney(value) <= 99999999n;
  } catch {
    return false;
  }
}
