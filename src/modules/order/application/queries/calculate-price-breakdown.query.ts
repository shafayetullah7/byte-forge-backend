import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { OrderCartIntegration } from '@/libs/integrations/order';
import { UserQueryService } from '@/modules/user/application/queries/user.query';
import { formatMoney } from '@/libs/cart/money.util';
import {
  assertOrderAmount,
  calculateShopTotals,
} from '../utils/calculate-shop-totals';
import { computeLineTotal, computeStockStatus } from '@/libs/cart/stock.util';
import {
  groupCheckoutItemsByShop,
  mapCheckoutItem,
  selectCheckoutItems,
} from '../utils/checkout-items';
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
    private readonly userQueryService: UserQueryService,
    private readonly orderRepository: OrderRepository,
  ) {}

  async executeByCartId(
    cartId: string,
    addressId: string,
    itemIds: string[],
    locale: string = 'en',
  ): Promise<PriceBreakdownResult> {
    try {
      const cart =
        await this.cartIntegration.getCartWithItemsAndShopById(cartId);
      if (!cart || !cart.userId) {
        throw new NotFoundException('Shipping address not found');
      }
      const address = await this.userQueryService.getAddressById(addressId);
      if (!address || address.userId !== cart.userId) {
        throw new NotFoundException('Shipping address not found');
      }
      const districtId = address.districtId;
      if (cart.items.length === 0) {
        return emptyBreakdown();
      }

      const selectedItems = selectCheckoutItems(cart.items, itemIds);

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
        const mapped = mapCheckoutItem(item, locale);
        const { productId, ...preview } = mapped;
        void productId;
        const inventory = inventoryMap.get(item.variantId) ?? null;
        const stockInfo = computeStockStatus(inventory);
        const thumbnail = item.variant?.product?.thumbnail;

        return {
          ...preview,
          lineTotal: computeLineTotal(mapped.price, mapped.quantity),
          thumbnail: thumbnail
            ? { id: thumbnail.id, url: thumbnail.url }
            : null,
          stockStatus: stockInfo.stockStatus,
          availableQuantity: stockInfo.availableQuantity,
        };
      });

      const shopGroups = groupCheckoutItemsByShop(items);

      const shopIds = Array.from(shopGroups.keys());
      const shippingRates =
        await this.orderRepository.getShopShippingRatesForDistrict(
          shopIds,
          districtId,
        );

      const rateMap = new Map(
        shippingRates.map((rate) => [rate.shopId, rate.cost]),
      );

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
