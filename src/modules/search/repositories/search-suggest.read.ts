import { and, asc, eq, exists, ilike, or, sql } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import type { DrizzleService } from '@/_db/drizzle/drizzle.service';
import {
  mediaTable,
  plantDetailsTable,
  productsTable,
  productTranslationsTable,
} from '@/_db/drizzle/schema';
import {
  shopAddressTable,
  shopAddressTranslationsTable,
  shopTable,
  shopTranslationsTable,
} from '@/_db/drizzle/schema/shop';
import { ShopStatusEnum } from '@/_db/drizzle/enum';
import type { CheckSellerSubscriptionQuery } from '@/modules/subscription/application/queries/check-seller-subscription.query';
import {
  escapeSearchPattern,
  searchMatchRank,
} from '../application/queries/search-suggest.ranking';

const englishProduct = alias(productTranslationsTable, 'english_product');
const englishShop = alias(shopTranslationsTable, 'english_shop');
const englishAddress = alias(shopAddressTranslationsTable, 'english_address');

type SearchEntitlement = Pick<
  CheckSellerSubscriptionQuery,
  'shopHasActiveEntitlement'
>;

export async function readSearchSuggestions(
  db: DrizzleService,
  subscription: SearchEntitlement,
  query: string,
  lang: string,
  now: Date,
  limit: number,
) {
  const search = query.trim();
  const pattern = `%${escapeSearchPattern(search)}%`;
  const candidates = plantCandidates(db, subscription, pattern, lang, now)
    .unionAll(shopCandidates(db, subscription, pattern, lang, now))
    .as('search_candidates');

  const rows = await db.client
    .select()
    .from(candidates)
    .orderBy(
      asc(searchMatchRank(search, candidates.name, candidates.slug)),
      asc(sql`lower(${candidates.name})`),
      asc(candidates.name),
      asc(candidates.type),
      asc(candidates.slug),
    )
    .limit(limit);

  return rows;
}

/** Match the public catalog's active, entitled plant visibility policy. */
function plantCandidates(
  db: DrizzleService,
  subscription: SearchEntitlement,
  pattern: string,
  lang: string,
  now: Date,
) {
  const searchFilter = or(
    ilike(productsTable.slug, pattern),
    exists(
      db.client
        .select({ id: productTranslationsTable.id })
        .from(productTranslationsTable)
        .where(
          and(
            eq(productTranslationsTable.productId, productsTable.id),
            or(
              ilike(productTranslationsTable.name, pattern),
              ilike(productTranslationsTable.shortDescription, pattern),
            ),
          ),
        ),
    ),
    exists(
      db.client
        .select({ id: plantDetailsTable.id })
        .from(plantDetailsTable)
        .where(
          and(
            eq(plantDetailsTable.productId, productsTable.id),
            or(
              ilike(plantDetailsTable.scientificName, pattern),
              ilike(plantDetailsTable.commonNames, pattern),
            ),
          ),
        ),
    ),
  );

  return db.client
    .select({
      type: sql<'plant' | 'shop'>`'plant'::text`.as('type'),
      slug: productsTable.slug,
      name: sql<string>`coalesce(${productTranslationsTable.name}, ${englishProduct.name}, ${productsTable.slug})`.as(
        'name',
      ),
      subtitle: sql<
        string | null
      >`coalesce(${shopTranslationsTable.name}, ${englishShop.name})`.as(
        'subtitle',
      ),
      imageId: mediaTable.id,
      imageUrl: mediaTable.url,
    })
    .from(productsTable)
    .innerJoin(shopTable, eq(shopTable.id, productsTable.shopId))
    .leftJoin(mediaTable, eq(mediaTable.id, productsTable.thumbnailId))
    .leftJoin(
      productTranslationsTable,
      and(
        eq(productTranslationsTable.productId, productsTable.id),
        eq(productTranslationsTable.locale, lang),
      ),
    )
    .leftJoin(
      englishProduct,
      and(
        eq(englishProduct.productId, productsTable.id),
        eq(englishProduct.locale, 'en'),
      ),
    )
    .leftJoin(
      shopTranslationsTable,
      and(
        eq(shopTranslationsTable.shopId, shopTable.id),
        eq(shopTranslationsTable.locale, lang),
      ),
    )
    .leftJoin(
      englishShop,
      and(eq(englishShop.shopId, shopTable.id), eq(englishShop.locale, 'en')),
    )
    .where(
      and(
        eq(productsTable.productType, 'plant'),
        eq(productsTable.status, 'ACTIVE'),
        eq(shopTable.status, ShopStatusEnum.ACTIVE),
        searchFilter,
        subscription.shopHasActiveEntitlement(shopTable.id, now),
      ),
    );
}

/** Match the public shop listing's active, entitled shop visibility policy. */
function shopCandidates(
  db: DrizzleService,
  subscription: SearchEntitlement,
  pattern: string,
  lang: string,
  now: Date,
) {
  const searchFilter = or(
    ilike(shopTable.slug, pattern),
    exists(
      db.client
        .select({ id: shopTranslationsTable.id })
        .from(shopTranslationsTable)
        .where(
          and(
            eq(shopTranslationsTable.shopId, shopTable.id),
            ilike(shopTranslationsTable.name, pattern),
          ),
        ),
    ),
  );

  return db.client
    .select({
      type: sql<'plant' | 'shop'>`'shop'::text`.as('type'),
      slug: shopTable.slug,
      name: sql<string>`coalesce(${shopTranslationsTable.name}, ${englishShop.name}, ${shopTable.slug})`.as(
        'name',
      ),
      subtitle: sql<
        string | null
      >`coalesce(${shopAddressTranslationsTable.district}, ${englishAddress.district}, case when ${shopTranslationsTable.id} is not null then ${shopTranslationsTable.tagline} else ${englishShop.tagline} end)`.as(
        'subtitle',
      ),
      imageId: mediaTable.id,
      imageUrl: mediaTable.url,
    })
    .from(shopTable)
    .leftJoin(mediaTable, eq(mediaTable.id, shopTable.logoId))
    .leftJoin(
      shopTranslationsTable,
      and(
        eq(shopTranslationsTable.shopId, shopTable.id),
        eq(shopTranslationsTable.locale, lang),
      ),
    )
    .leftJoin(
      englishShop,
      and(eq(englishShop.shopId, shopTable.id), eq(englishShop.locale, 'en')),
    )
    .leftJoin(shopAddressTable, eq(shopAddressTable.shopId, shopTable.id))
    .leftJoin(
      shopAddressTranslationsTable,
      and(
        eq(shopAddressTranslationsTable.addressId, shopAddressTable.id),
        eq(shopAddressTranslationsTable.locale, lang),
      ),
    )
    .leftJoin(
      englishAddress,
      and(
        eq(englishAddress.addressId, shopAddressTable.id),
        eq(englishAddress.locale, 'en'),
      ),
    )
    .where(
      and(
        eq(shopTable.status, ShopStatusEnum.ACTIVE),
        searchFilter,
        subscription.shopHasActiveEntitlement(shopTable.id, now),
      ),
    );
}
