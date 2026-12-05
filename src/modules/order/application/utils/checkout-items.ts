import type { OrderCartIntegration } from '@/libs/integrations/order';
import { resolveTranslation } from '@/libs/utils/resolve-translation.util';
import type { PlaceOrderItem } from '../commands/place-order.command.types';

type CheckoutCart = NonNullable<
  Awaited<ReturnType<OrderCartIntegration['getCartWithItemsAndShopById']>>
>;
type CartItem = CheckoutCart['items'][number];

export function selectCheckoutItems<T extends { id: string }>(
  items: T[],
  itemIds: string[],
): T[] {
  const selectedIds = new Set(itemIds);
  return items.filter((item) => selectedIds.has(item.id));
}

export function mapCheckoutItem(
  item: CartItem,
  locale: string,
): PlaceOrderItem {
  const variant = item.variant;
  const product = variant?.product;
  const translation = product?.translations?.find((t) => t.locale === locale);
  const variantTranslation = variant?.translations?.find(
    (t) => t.locale === locale,
  );
  const shopTranslation = resolveTranslation(
    product?.shop?.translations ?? null,
    locale,
  );

  return {
    id: item.id,
    variantId: item.variantId,
    productId: product?.id ?? '',
    quantity: item.quantity,
    price: variant?.price ?? '0.00',
    productName: translation?.name ?? 'Unknown Product',
    productSlug: product?.slug ?? '',
    shopId: product?.shopId ?? '',
    shopName: shopTranslation?.name ?? 'Unknown Shop',
    variantTitle: variantTranslation?.title ?? undefined,
    sku: variant?.sku ?? undefined,
  };
}

export function groupCheckoutItemsByShop<T extends { shopId: string }>(
  items: T[],
): Map<string, T[]> {
  const groups = new Map<string, T[]>();
  for (const item of items) {
    const group = groups.get(item.shopId);
    if (group) {
      group.push(item);
    } else {
      groups.set(item.shopId, [item]);
    }
  }
  return groups;
}
