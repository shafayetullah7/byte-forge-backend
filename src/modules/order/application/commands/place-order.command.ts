import {
  BadRequestException,
  HttpStatus,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { I18nService } from 'nestjs-i18n';
import { DrizzleService } from '@/_db/drizzle/drizzle.service';
import {
  OrderStatusEnum,
  PaymentStatusEnum,
  ProductStatusEnum,
} from '@/_db/drizzle/enum';
import {
  OrderCartIntegration,
  OrderUserAddressIntegration,
} from '@/libs/integrations/order';
import { getCartQuantityError } from '@/libs/cart/quantity.util';
import { formatMoney, lineTotalMinor } from '@/libs/cart/money.util';
import {
  assertOrderAmount,
  calculateShopTotals,
} from '../utils/calculate-shop-totals';
import { computeStockStatus } from '@/libs/cart/stock.util';
import { resolveTranslation } from '@/libs/utils/resolve-translation.util';
import {
  NotificationEventNames,
  OrderPlacedEvent,
} from '@/libs/modules/events/events';
import { CustomException } from '@/libs/exceptions/custom.exception';
import { ErrorCode } from '@/libs/modules/response/dto/error.schema';
import { InventoryCommandService } from '@/modules/inventory/application/commands/inventory.command';
import { PaymentQueryService } from '@/modules/payment/application/queries';
import { CheckSellerSubscriptionQuery } from '@/modules/subscription/application/queries/check-seller-subscription.query';
import { checkoutGroupId } from '../utils/checkout-group-id';
import { OrderRepository } from '../../repositories/order.repository';
import type {
  PlaceOrderItem,
  PlaceOrderParams,
  PlaceOrderResult,
} from './place-order.command.types';

/**
 * Checkout orchestration. Cross-module cart/address/payment access goes through
 * `@/libs/integrations/order` until Cart/Address modules are fully decoupled.
 */
@Injectable()
export class PlaceOrderCommand {
  private readonly logger = new Logger(PlaceOrderCommand.name);

  constructor(
    private readonly cartIntegration: OrderCartIntegration,
    private readonly addressIntegration: OrderUserAddressIntegration,
    private readonly orderRepository: OrderRepository,
    private readonly db: DrizzleService,
    private readonly paymentQueryService: PaymentQueryService,
    private readonly inventoryCommandService: InventoryCommandService,
    private readonly eventEmitter: EventEmitter2,
    private readonly checkSellerSubscription: CheckSellerSubscriptionQuery,
    private readonly i18n: I18nService,
  ) {}

  async execute(params: PlaceOrderParams): Promise<PlaceOrderResult> {
    const lang = params.lang ?? 'en';

    const groupId = checkoutGroupId(params);

    const { result, replayed } = await this.db.transaction(async (tx) => {
      const lockedCart = await this.cartIntegration.getCartById(params.cartId, {
        tx,
        lock: true,
      });
      if (!lockedCart || lockedCart.userId !== params.userId) {
        throw new NotFoundException('Cart not found');
      }

      const existing = await this.orderRepository.findCheckoutGroup(
        groupId,
        params.userId,
        tx,
      );
      if (existing) {
        const orders = existing.orders.map((order) => ({
          orderId: order.id,
          orderNumber: order.orderNumber,
          shopId: order.shopId,
          shopName:
            resolveTranslation(order.shop?.translations, lang)?.name ??
            'Unknown Shop',
          total: order.total,
          itemCount: order.items.length,
        }));
        return {
          replayed: true,
          result: {
            orderGroupId: existing.id,
            orderNumbers: orders.map((order) => order.orderNumber),
            totalAmount: existing.totalAmount,
            orders,
          },
        };
      }

      const catalogMethod =
        await this.paymentQueryService.resolveActivePaymentMethod(
          params.paymentMethod,
        );

      const address = await this.addressIntegration.findById(params.addressId);
      if (!address) {
        throw new NotFoundException('Shipping address not found');
      }

      if (address.userId !== params.userId) {
        throw new BadRequestException('This address does not belong to you');
      }

      const cart = await this.cartIntegration.getCartWithItemsAndShopById(
        params.cartId,
        tx,
      );
      if (!cart || cart.items.length === 0) {
        throw new NotFoundException('Cart is empty');
      }

      const itemIdSet = new Set(params.itemIds);
      const selectedItems = cart.items.filter((item) => itemIdSet.has(item.id));

      if (
        itemIdSet.size === 0 ||
        itemIdSet.size !== params.itemIds.length ||
        selectedItems.length !== itemIdSet.size
      ) {
        throw new BadRequestException('No valid items selected for order');
      }

      for (const item of selectedItems) {
        if (
          !item.variant?.isActive ||
          item.variant.product?.status !== ProductStatusEnum.ACTIVE ||
          !item.variant.product.shop
        ) {
          throw new BadRequestException('Selected product is not available');
        }
        const quantityError = getCartQuantityError(item.quantity);
        if (quantityError) throw new BadRequestException(quantityError);
      }

      const variantIds = selectedItems.map((item) => item.variantId);
      const inventories = await this.cartIntegration.getInventoryByVariantIds(
        variantIds,
        tx,
      );
      const inventoryMap = new Map(
        inventories.map((inv) => [inv.variantId, inv]),
      );

      const items: PlaceOrderItem[] = selectedItems.map((item) => {
        const variant = item.variant;
        const product = variant?.product;
        const shop = product?.shop;
        const translation = product?.translations?.find(
          (t) => t.locale === lang,
        );
        const variantTranslation = variant?.translations?.find(
          (t) => t.locale === lang,
        );
        const shopTranslation = resolveTranslation(
          shop?.translations ?? null,
          lang,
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
      });

      const stockCheckErrors: string[] = [];
      for (const item of items) {
        const inventory = inventoryMap.get(item.variantId) ?? null;
        const stockInfo = computeStockStatus(inventory);

        if (stockInfo.stockStatus === 'out_of_stock') {
          stockCheckErrors.push(`${item.productName} is out of stock`);
        } else if (
          stockInfo.availableQuantity !== null &&
          stockInfo.availableQuantity < item.quantity
        ) {
          stockCheckErrors.push(
            `Insufficient stock for ${item.productName}. Available: ${stockInfo.availableQuantity}, Requested: ${item.quantity}`,
          );
        }
      }

      if (stockCheckErrors.length > 0) {
        throw new BadRequestException(stockCheckErrors);
      }

      const shopGroups = new Map<string, PlaceOrderItem[]>();
      for (const item of items) {
        const existing = shopGroups.get(item.shopId) || [];
        existing.push(item);
        shopGroups.set(item.shopId, existing);
      }

      await this.assertShopsAcceptOrders(shopGroups, lang);

      const districtId = address.districtId;
      const shopIds = Array.from(shopGroups.keys());

      const shippingRates =
        await this.orderRepository.getShopShippingRatesForDistrict(
          shopIds,
          districtId,
          tx,
        );

      const rateMap = new Map<string, string>();
      for (const rate of shippingRates) {
        rateMap.set(rate.shopId, rate.cost);
      }

      const districtName = await this.orderRepository.getDistrictTranslatedName(
        districtId,
        lang,
        tx,
      );

      await this.inventoryCommandService.lockOrderVariants(variantIds, tx);

      const totalsByShop = new Map(
        Array.from(shopGroups, ([shopId, shopItems]) => [
          shopId,
          calculateShopTotals(shopItems, rateMap.get(shopId)),
        ]),
      );
      const groupTotal = [...totalsByShop.values()].reduce(
        (sum, totals) => sum + totals.total,
        0n,
      );
      assertOrderAmount(groupTotal);
      const orderResults: PlaceOrderResult['orders'] = [];
      const orderNumbers: string[] = [];

      const orderGroup = await this.orderRepository.createOrderGroup(
        {
          id: groupId,
          userId: params.userId,
          totalAmount: '0',
        },
        { tx },
      );

      for (const [shopId, shopItems] of shopGroups) {
        const { subtotal, shipping, tax, total } = totalsByShop.get(shopId)!;

        const orderNumber = await this.orderRepository.nextOrderNumber({ tx });

        const order = await this.orderRepository.createOrder(
          {
            orderNumber,
            userId: params.userId,
            shopId,
            groupId: orderGroup.id,
            status: OrderStatusEnum.PENDING_PAYMENT,
            subtotal: formatMoney(subtotal),
            shippingCost: formatMoney(shipping),
            tax: formatMoney(tax),
            total: formatMoney(total),
            paymentStatus: PaymentStatusEnum.PENDING,
            paymentMethod: catalogMethod.key,
            paymentMethodId: catalogMethod.id,
            notes: params.notes ?? null,
          },
          { tx },
        );

        orderNumbers.push(order.orderNumber);

        const orderItemsData = shopItems.map((item) => ({
          orderId: order.id,
          variantId: item.variantId,
          productId: item.productId,
          productName: item.productName,
          variantTitle: item.variantTitle ?? null,
          sku: item.sku ?? null,
          unitPrice: item.price,
          quantity: item.quantity,
          subtotal: formatMoney(lineTotalMinor(item.price, item.quantity)),
        }));

        await this.orderRepository.createOrderItems(orderItemsData, { tx });

        await this.inventoryCommandService.reserveForOrder(
          shopItems.map((item) => ({
            variantId: item.variantId,
            shopId: item.shopId,
            quantity: item.quantity,
            productName: item.productName,
          })),
          order.id,
          params.userId,
          tx,
        );

        await this.orderRepository.createOrderAddress(
          {
            orderId: order.id,
            recipientName: address.recipientName,
            phone: address.phone,
            addressLine1: address.addressLine1,
            addressLine2: address.addressLine2 ?? null,
            city: districtName,
            state: null,
            postalCode: address.postalCode ?? null,
            country: address.country,
            companyName: address.companyName ?? null,
            deliveryInstructions: address.deliveryInstructions ?? null,
          },
          { tx },
        );

        await this.orderRepository.createOrderStatusHistory(
          {
            orderId: order.id,
            fromStatus: null,
            toStatus: OrderStatusEnum.PENDING_PAYMENT,
            notes: `Order placed with ${catalogMethod.displayName}`,
            changedBy: params.userId,
          },
          { tx },
        );

        orderResults.push({
          orderId: order.id,
          orderNumber: order.orderNumber,
          shopId,
          shopName: shopItems[0].shopName,
          total: formatMoney(total),
          itemCount: shopItems.length,
        });
      }

      await this.orderRepository.updateOrderGroup(
        orderGroup.id,
        { totalAmount: formatMoney(groupTotal) },
        { tx },
      );

      await this.cartIntegration.removeOrderedItems(
        selectedItems.map((item) => item.id),
        { tx },
      );

      return {
        replayed: false,
        result: {
          orderGroupId: orderGroup.id,
          orderNumbers,
          totalAmount: formatMoney(groupTotal),
          orders: orderResults,
        },
      };
    });

    if (!replayed) {
      try {
        this.eventEmitter.emit(
          NotificationEventNames.ORDER_PLACED,
          new OrderPlacedEvent({
            orderGroupId: result.orderGroupId,
            buyerUserId: params.userId,
            totalAmount: result.totalAmount,
            orders: result.orders.map((o) => ({
              orderId: o.orderId,
              orderNumber: o.orderNumber,
              shopId: o.shopId,
              shopName: o.shopName,
              total: o.total,
            })),
          }),
        );
      } catch (error) {
        this.logger.error(
          `Order placement notification failed for group ${result.orderGroupId}`,
          error instanceof Error ? error.stack : undefined,
        );
      }
    }

    return result;
  }

  private async assertShopsAcceptOrders(
    shopGroups: Map<string, PlaceOrderItem[]>,
    lang: string,
  ): Promise<void> {
    const shopIds = Array.from(shopGroups.keys());
    const entitlements =
      await this.checkSellerSubscription.executeMany(shopIds);

    const unavailableShopNames = shopIds
      .filter((shopId) => !entitlements.get(shopId)?.active)
      .map((shopId) => shopGroups.get(shopId)?.[0]?.shopName)
      .filter((name): name is string => Boolean(name));

    if (unavailableShopNames.length === 0) {
      return;
    }

    const message =
      unavailableShopNames.length === 1
        ? this.i18n.t('message.error.shopUnavailableForOrdersNamed', {
            lang,
            args: { shopName: unavailableShopNames[0] },
          })
        : this.i18n.t('message.error.shopUnavailableForOrders', { lang });

    throw new CustomException({
      message,
      statusCode: HttpStatus.BAD_REQUEST,
      errorCode: ErrorCode.SHOP_UNAVAILABLE,
    });
  }
}
