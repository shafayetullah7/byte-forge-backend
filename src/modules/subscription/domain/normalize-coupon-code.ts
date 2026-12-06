/** Coupon identity is case-insensitive and ignores surrounding whitespace. */
export function normalizeCouponCode(code: string): string {
  return code.trim().toUpperCase();
}
