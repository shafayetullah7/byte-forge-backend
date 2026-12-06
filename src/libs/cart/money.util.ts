/** Exact arithmetic for non-negative decimal(?, 2) commerce amounts. */
export function parseMoney(value: string): bigint {
  if (!/^\d+(?:\.\d{1,2})?$/.test(value)) {
    throw new Error('Invalid monetary amount');
  }
  const [whole, fraction = ''] = value.split('.');
  return BigInt(whole) * 100n + BigInt(fraction.padEnd(2, '0'));
}

export function formatMoney(minor: bigint): string {
  if (minor < 0n) throw new Error('Invalid monetary amount');
  const whole = minor / 100n;
  const fraction = minor % 100n;
  return `${whole}.${String(fraction).padStart(2, '0')}`;
}

export function lineTotalMinor(price: string, quantity: number): bigint {
  if (!Number.isSafeInteger(quantity) || quantity < 0) {
    throw new Error('Invalid monetary quantity');
  }
  return parseMoney(price) * BigInt(quantity);
}
