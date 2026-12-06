import {
  and,
  count,
  desc,
  eq,
  exists,
  ilike,
  inArray,
  or,
  type SQL,
} from 'drizzle-orm';
import type { DrizzleService } from '@/_db/drizzle/drizzle.service';
import { shopTable, shopTranslationsTable } from '@/_db/drizzle/schema/shop';
import { ShopStatusEnum } from '@/_db/drizzle/enum';
import type { ListPublicShopsQueryDto } from '../controllers/dto/list-public-shops-query.dto';
import type { CheckSellerSubscriptionQuery } from '@/modules/subscription/application/queries/check-seller-subscription.query';

export async function readPublicShopPage(
  db: DrizzleService,
  checkSellerSubscription: CheckSellerSubscriptionQuery,
  query: ListPublicShopsQueryDto,
) {
  const { page, limit, search, sort } = query;
  const offset = (page - 1) * limit;

  const visibility = eq(shopTable.status, ShopStatusEnum.ACTIVE);

  const trimmedSearch = search?.trim();
  const searchFilter = trimmedSearch
    ? or(
        ilike(shopTable.slug, `%${trimmedSearch}%`),
        exists(
          db.client
            .select({ id: shopTranslationsTable.id })
            .from(shopTranslationsTable)
            .where(
              and(
                eq(shopTranslationsTable.shopId, shopTable.id),
                ilike(shopTranslationsTable.name, `%${trimmedSearch}%`),
              ),
            ),
        ),
      )
    : undefined;

  const where = and(
    visibility,
    searchFilter,
    checkSellerSubscription.shopHasActiveEntitlement(shopTable.id),
  );

  const orderBy =
    sort === 'newest'
      ? [desc(shopTable.createdAt)]
      : [desc(shopTable.createdAt)];

  const shopWith = {
    translations: true,
    logo: true,
    banner: true,
    shopAddressTable: {
      with: { translations: true },
    },
  } as const;

  // Relational findMany + translation exists corrupts shop table alias in SQL.
  const shops = trimmedSearch
    ? await loadShopsByFilteredIds(db, where, orderBy, limit, offset)
    : await db.client.query.shopTable.findMany({
        where,
        orderBy,
        limit,
        offset,
        with: shopWith,
      });

  const [{ total }] = await db.client
    .select({ total: count() })
    .from(shopTable)
    .where(where);

  return { shops, total };
}

async function loadShopsByFilteredIds(
  db: DrizzleService,
  where: SQL | undefined,
  orderBy: ReturnType<typeof desc>[],
  limit: number,
  offset: number,
) {
  const idRows = await db.client
    .select({ id: shopTable.id })
    .from(shopTable)
    .where(where)
    .orderBy(...orderBy)
    .limit(limit)
    .offset(offset);

  const shopIds = idRows.map((row) => row.id);
  if (shopIds.length === 0) {
    return [];
  }

  const shopsRaw = await db.client.query.shopTable.findMany({
    where: inArray(shopTable.id, shopIds),
    with: {
      translations: true,
      logo: true,
      banner: true,
      shopAddressTable: {
        with: { translations: true },
      },
    },
  });

  const shopById = new Map(shopsRaw.map((shop) => [shop.id, shop]));
  return shopIds
    .map((id) => shopById.get(id))
    .filter((shop): shop is NonNullable<typeof shop> => shop != null);
}
