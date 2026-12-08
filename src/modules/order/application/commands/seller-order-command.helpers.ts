import {
  BadRequestException,
  ForbiddenException,
  HttpStatus,
  NotFoundException,
} from '@nestjs/common';
import type { DrizzleTx } from '@/libs/db/types';
import { I18nService } from 'nestjs-i18n';
import type { CatalogQueryService } from '@/modules/catalog/application/queries';
import type { TAuthorizedShop } from '@/libs/types';
import { CustomException } from '@/libs/exceptions/custom.exception';
import { ErrorCode } from '@/libs/modules/response/dto/error.schema';
import { CheckSellerSubscriptionQuery } from '@/modules/subscription/application/queries/check-seller-subscription.query';
import { loadProductSummaries } from '../utils/load-product-summaries';
import {
  buildMapSellerOrderContext,
  mapSellerOrder,
} from '../../mappers/seller-orders.mapper';
import { OrderDomainError } from '../../domain/order.errors';
import type { OrderRepository } from '../../repositories/order.repository';
import { assertOrderNotStale } from '../assert-order-not-stale.util';
import type { SellerOrderWithRelations } from '../../repositories/order.repository.types';

/** Seller mappers live under `modules/order/mappers/`. */
export async function mapSellerOrderResponse(
  order: SellerOrderWithRelations,
  shop: TAuthorizedShop,
  lang: string,
  catalogQueryService: CatalogQueryService,
  checkSellerSubscription?: CheckSellerSubscriptionQuery,
  tx?: DrizzleTx,
) {
  const productSummaries = await loadProductSummaries(
    catalogQueryService,
    order.items.map((item) => item.productId),
    lang,
    tx,
  );

  const context = buildMapSellerOrderContext(shop, lang);
  if (checkSellerSubscription) {
    context.subscriptionFulfillmentAllowed =
      await isSellerSubscriptionFulfillmentAllowed(
        checkSellerSubscription,
        shop.id,
        tx,
      );
  }

  return mapSellerOrder(order, lang, context, productSummaries);
}

export async function isSellerSubscriptionFulfillmentAllowed(
  checkSellerSubscription: CheckSellerSubscriptionQuery,
  shopId: string,
  tx?: DrizzleTx,
): Promise<boolean> {
  const entitlement = tx
    ? await checkSellerSubscription.execute(shopId, new Date(), tx)
    : await checkSellerSubscription.execute(shopId);
  return entitlement.active;
}

export async function assertSellerSubscriptionAllowsFulfillment(
  checkSellerSubscription: CheckSellerSubscriptionQuery,
  shopId: string,
  lang: string,
  i18n: I18nService,
  tx?: DrizzleTx,
): Promise<void> {
  const entitlement = await checkSellerSubscription.execute(
    shopId,
    new Date(),
    tx,
  );
  if (entitlement.active) {
    return;
  }

  throw new CustomException({
    message: i18n.t('message.error.subscriptionRequiredForFulfillment', {
      lang,
    }),
    statusCode: HttpStatus.FORBIDDEN,
    errorCode: ErrorCode.SUBSCRIPTION_REQUIRED,
  });
}

export function rethrowOrderDomainError(error: unknown): never {
  if (error instanceof OrderDomainError) {
    throw new BadRequestException(error.message);
  }
  throw error;
}

export function requireSellerOrderDetail(
  order: SellerOrderWithRelations | null | undefined,
  message: string,
): SellerOrderWithRelations {
  if (!order) {
    throw new NotFoundException(message);
  }
  return order;
}

/** Keep the trusted shop context and mutation audit actor bound together. */
export function assertSellerOrderActor(
  shop: TAuthorizedShop,
  actorId: string,
): void {
  if (!actorId || !shop.id || shop.ownerId !== actorId) {
    throw new ForbiddenException('No active shop found for this seller');
  }
}

/** Resolve the seller-owned order under its existing write lock. */
export async function requireLockedSellerOrder(
  repository: OrderRepository,
  orderId: string,
  shopId: string,
  expectedUpdatedAt: string | undefined,
  tx: DrizzleTx,
) {
  const order = await repository.getOrderByIdAndShopId(orderId, shopId, {
    tx,
    lock: true,
  });
  if (!order) {
    throw new NotFoundException('Order not found');
  }
  assertOrderNotStale(order.updatedAt, expectedUpdatedAt);
  return order;
}
