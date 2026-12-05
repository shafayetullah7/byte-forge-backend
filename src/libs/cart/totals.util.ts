import { formatMoney, lineTotalMinor } from './money.util';

export function computeCartTotals(
  items: { price: string; quantity: number }[],
): { totalQuantity: number; subtotal: string } {
  const totalQuantity = items.reduce((sum, i) => sum + i.quantity, 0);
  const subtotal = items.reduce(
    (sum, i) => sum + lineTotalMinor(i.price, i.quantity),
    0n,
  );
  return {
    totalQuantity,
    subtotal: formatMoney(subtotal),
  };
}
