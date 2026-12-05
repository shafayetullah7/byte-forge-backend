import { Injectable, Logger } from '@nestjs/common';
import {
  OrderCartIntegration,
  OrderUserAddressIntegration,
} from '@/libs/integrations/order';
import { formatMoney } from '@/libs/cart/money.util';
import {
  assertOrderAmount,
  calculateShopTotals,
} from '../utils/calculate-shop-totals';
import { computeLineTotal, computeStockStatus } from '@/libs/cart/stock.util';
import { resolveTranslation } from '@/libs/utils/resolve-translation.util';
import { OrderRepository } from '../../repositories/order.repository';

export type CheckoutCartItem = {
  id: string;
  variantId: string;
  quantity: number;
  price: string;
  lineTotal: string;
  productName: string;
  productSlug: string;
  shopId: string;
  shopName: string;
  thumbnail: { id: string; url: string } | null;
  stockStatus: 'in_stock' | 'low_stock' | 'out_of_stock';
  availableQuantity: number | null;
  variantTitle?: string;
  sku?: string;
};

export type ShopBreakdown = {
  shopId: string;
  shopName: string;
  items: CheckoutCartItem[];
  itemsSubtotal: string;
  shippingCost: string;
};

export type PriceBreakdownResult = {
  subtotal: string;
  shipping: string;
  tax: string;
  total: string;
  shopBreakdowns: ShopBreakdown[];
};

@Injectable()
export class CalculatePriceBreakdownQuery {
  private readonly logger = new Logger(CalculatePriceBreakdownQuery.name);

  constructor(
    private readonly cartIntegration: OrderCartIntegration,
    private readonly addressIntegration: OrderUserAddressIntegration,
    private readonly orderRepository: OrderRepository,
  ) {}

  async executeByCartId(
    cartId: string,
    addressId: string,
    itemIds: string[],
    locale: string = 'en',
  ): Promise<PriceBreakdownResult> {
    try {
      const address = await this.addressIntegration.findById(addressId);
      if (!address) {
        return emptyBreakdown();
      }

      const districtId = address.districtId;
      const cart =
        await this.cartIntegration.getCartWithItemsAndShopById(cartId);

      if (!cart || cart.items.length === 0) {
        return emptyBreakdown();
      }

      const itemIdSet = new Set(itemIds);
      const selectedItems = cart.items.filter((item) => itemIdSet.has(item.id));

      if (selectedItems.length === 0) {
        return emptyBreakdown();
      }

      const variantIds = selectedItems.map((item) => item.variantId);
      const inventories =
        await this.cartIntegration.getInventoryByVariantIds(variantIds);
      const inventoryMap = new Map(
        inventories.map((inv) => [inv.variantId, inv]),
      );

      const items: CheckoutCartItem[] = selectedItems.map((item) => {
        const variant = item.variant;
        const product = variant?.product;
        const shop = product?.shop;
        const translation = product?.translations?.find(
          (t) => t.locale === locale,
        );
        const variantTranslation = variant?.translations?.find(
          (t) => t.locale === locale,
        );
        const shopTranslation = resolveTranslation(
          shop?.translations ?? null,
          locale,
        );
        const inventory = inventoryMap.get(item.variantId) ?? null;
        const stockInfo = computeStockStatus(inventory);

        const price = variant?.price ?? '0.00';
        const lineTotal = computeLineTotal(price, item.quantity);

        return {
          id: item.id,
          variantId: item.variantId,
          quantity: item.quantity,
          price,
          lineTotal,
          productName: translation?.name ?? 'Unknown Product',
          productSlug: product?.slug ?? '',
          shopId: product?.shopId ?? '',
          shopName: shopTranslation?.name ?? 'Unknown Shop',
          thumbnail: product?.thumbnail
            ? { id: product.thumbnail.id, url: product.thumbnail.url }
            : null,
          stockStatus: stockInfo.stockStatus,
          availableQuantity: stockInfo.availableQuantity,
          variantTitle: variantTranslation?.title ?? undefined,
          sku: variant?.sku ?? undefined,
        };
      });

      const shopGroups = new Map<string, CheckoutCartItem[]>();
      for (const item of items) {
        const existing = shopGroups.get(item.shopId) || [];
        existing.push(item);
        shopGroups.set(item.shopId, existing);
      }

      const shopIds = Array.from(shopGroups.keys());
      const shippingRates =
        await this.orderRepository.getShopShippingRatesForDistrict(
          shopIds,
          districtId,
        );

      const rateMap = new Map<string, string>();
      for (const rate of shippingRates) {
        rateMap.set(rate.shopId, rate.cost);
      }

      const shopBreakdowns: ShopBreakdown[] = [];
      let subtotal = 0n;
      let totalShipping = 0n;
      let tax = 0n;

      for (const [shopId, shopItems] of shopGroups) {
        const totals = calculateShopTotals(shopItems, rateMap.get(shopId));
        totalShipping += totals.shipping;
        subtotal += totals.subtotal;
        tax += totals.tax;

        shopBreakdowns.push({
          shopId,
          shopName: shopItems[0].shopName,
          items: shopItems,
          itemsSubtotal: formatMoney(totals.subtotal),
          shippingCost: formatMoney(totals.shipping),
        });
      }

      const total = subtotal + totalShipping + tax;
      assertOrderAmount(total);

      return {
        subtotal: formatMoney(subtotal),
        shipping: formatMoney(totalShipping),
        tax: formatMoney(tax),
        total: formatMoney(total),
        shopBreakdowns,
      };
    } catch (error) {
      this.logger.error(
        `Failed to calculate price breakdown for cart ${cartId}`,
        error instanceof Error ? error.stack : undefined,
      );
      throw error;
    }
  }
}

function emptyBreakdown(): PriceBreakdownResult {
  return {
    subtotal: '0',
    shipping: '0',
    tax: '0',
    total: '0',
    shopBreakdowns: [],
  };
}
