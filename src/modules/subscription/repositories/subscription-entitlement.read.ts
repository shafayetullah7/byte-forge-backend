import { gt, inArray, type SQLWrapper } from 'drizzle-orm';
import type { DrizzleService } from '@/_db/drizzle/drizzle.service';
import { shopSubscriptionsTable } from '@/_db/drizzle/schema/subscription/shop-subscriptions.schema';

/** Keep the IN subquery compatible with aliased Drizzle relational queries. */
export function buildActiveShopEntitlementFilter(
  db: DrizzleService,
  shopIdColumn: SQLWrapper,
  now: Date,
) {
  return inArray(
    shopIdColumn,
    db.client
      .select({ shopId: shopSubscriptionsTable.shopId })
      .from(shopSubscriptionsTable)
      .where(gt(shopSubscriptionsTable.currentPeriodEnd, now)),
  );
}
