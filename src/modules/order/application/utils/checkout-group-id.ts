import { createHash } from 'node:crypto';
import type { PlaceOrderParams } from '../commands/place-order.command.types';

/** Deterministic UUIDv8 for a checkout's immutable request identity. */
export function checkoutGroupId(params: PlaceOrderParams): string {
  const canonical = JSON.stringify([
    'byte-forge-checkout-v1',
    params.userId.toLowerCase(),
    params.cartId.toLowerCase(),
    params.addressId.toLowerCase(),
    params.itemIds.map((id) => id.toLowerCase()).sort(),
    params.paymentMethod,
    params.notes ?? null,
  ]);
  const hex = createHash('sha256').update(canonical).digest('hex');
  return [
    hex.slice(0, 8),
    hex.slice(8, 12),
    '8' + hex.slice(13, 16),
    '8' + hex.slice(17, 20),
    hex.slice(20, 32),
  ].join('-');
}
