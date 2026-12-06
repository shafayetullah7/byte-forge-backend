import { Injectable } from '@nestjs/common';
import { and, asc, eq, exists, ilike, or, sql } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import { DrizzleService } from '@/_db/drizzle/drizzle.service';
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
import { CheckSellerSubscriptionQuery } from '@/modules/subscription/application/queries/check-seller-subscription.query';
import type { SearchSuggestQueryDto } from '../../controllers/dto/search-suggest-query.dto';
import {
  escapeSearchPattern,
  searchMatchRank,
  type SearchSuggestCandidate,
} from './search-suggest.ranking';

const englishProduct = alias(productTranslationsTable, 'english_product');
const englishShop = alias(shopTranslationsTable, 'english_shop');
const englishAddress = alias(shopAddressTranslationsTable, 'english_address');

export type SearchSuggestItem = SearchSuggestCandidate;

export type SearchSuggestResult = {
  items: SearchSuggestItem[];
};

@Injectable()
export class SearchSuggestQuery {
  constructor(
    private readonly db: DrizzleService,
    private readonly checkSellerSubscription: CheckSellerSubscriptionQuery,
  ) {}

  async execute(
    dto: SearchSuggestQueryDto,
    lang: string = 'en',
  ): Promise<SearchSuggestResult> {
    const search = dto.q.trim();
    const pattern = `%${escapeSearchPattern(search)}%`;
    const now = new Date();
    const candidates = this.plantCandidates(pattern, lang, now)
      .unionAll(this.shopCandidates(pattern, lang, now))
      .as('search_candidates');

    const rows = await this.db.client
      .select()
      .from(candidates)
      .orderBy(
        asc(searchMatchRank(search, candidates.name, candidates.slug)),
        asc(sql`lower(${candidates.name})`),
        asc(candidates.name),
        asc(candidates.type),
        asc(candidates.slug),
      )
      .limit(dto.limit ?? 20);

    return {
      items: rows.map((row) => ({
        type: row.type,
        slug: row.slug,
        name: row.name,
        subtitle: row.subtitle ?? undefined,
        image:
          row.imageId && row.imageUrl
            ? { id: row.imageId, url: row.imageUrl }
            : null,
      })),
    };
  }

  /** Match the public catalog's active, entitled plant visibility policy. */
  private plantCandidates(pattern: string, lang: string, now: Date) {
    const searchFilter = or(
      ilike(productsTable.slug, pattern),
      exists(
        this.db.client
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
        this.db.client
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

    return this.db.client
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
          this.checkSellerSubscription.shopHasActiveEntitlement(
            shopTable.id,
            now,
          ),
        ),
      );
  }

  /** Match the public shop listing's active, entitled shop visibility policy. */
  private shopCandidates(pattern: string, lang: string, now: Date) {
    const searchFilter = or(
      ilike(shopTable.slug, pattern),
      exists(
        this.db.client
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

    return this.db.client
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
          this.checkSellerSubscription.shopHasActiveEntitlement(
            shopTable.id,
            now,
          ),
        ),
      );
  }
}
