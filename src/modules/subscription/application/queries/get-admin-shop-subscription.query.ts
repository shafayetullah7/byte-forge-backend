import { Injectable } from '@nestjs/common';
import { DrizzleService } from '@/_db/drizzle/drizzle.service';
import {
  toAdminShopSubscriptionResponse,
  type AdminShopSubscriptionResponse,
} from '../../mappers/shop-subscription.mapper';
import { ShopSubscriptionRepository } from '../../repositories/shop-subscription.repository';
import { SubscriptionInvoiceRepository } from '../../repositories/subscription-invoice.repository';

import { RECENT_SUBSCRIPTION_INVOICE_LIMIT } from '../subscription.constants';
import { assertShopExists } from '../utils/assert-shop-exists';

@Injectable()
export class GetAdminShopSubscriptionQuery {
  constructor(
    private readonly db: DrizzleService,
    private readonly shopSubscriptionRepository: ShopSubscriptionRepository,
    private readonly subscriptionInvoiceRepository: SubscriptionInvoiceRepository,
  ) {}

  async execute(shopId: string): Promise<AdminShopSubscriptionResponse> {
    await assertShopExists(this.db, shopId);

    const [subscription, invoices] = await Promise.all([
      this.shopSubscriptionRepository.findByShopId(shopId),
      this.subscriptionInvoiceRepository.findByShopId({
        shopId,
        limit: RECENT_SUBSCRIPTION_INVOICE_LIMIT,
      }),
    ]);

    return toAdminShopSubscriptionResponse(shopId, subscription, invoices);
  }
}
