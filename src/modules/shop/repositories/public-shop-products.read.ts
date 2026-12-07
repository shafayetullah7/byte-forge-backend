import {
  and,
  asc,
  count,
  desc,
  eq,
  ilike,
  or,
  sql,
  type SQL,
} from 'drizzle-orm';
import type { DrizzleService } from '@/_db/drizzle/drizzle.service';
import {
  mediaTable,
  productTranslationsTable,
  productVariantsTable,
  productsTable,
  reviewsTable,
} from '@/_db/drizzle/schema';
import { shopTable } from '@/_db/drizzle/schema/shop';
import { ReviewStatusEnum } from '@/_db/drizzle/enum';
import type { ListPublicShopProductsQueryDto } from '../controllers/dto/list-public-shop-products-query.dto';

export function findPublicShopBySlug(db: DrizzleService, slug: string) {
  return db.client.query.shopTable.findFirst({
    where: eq(shopTable.slug, slug),
  });
}

export function publicShopProductOrder(
  sort: ListPublicShopProductsQueryDto['sort'],
  averageRating: SQL,
  reviewCount: SQL,
): SQL[] {
  const stableOrder = [desc(productsTable.createdAt), asc(productsTable.id)];
  switch (sort) {
    case 'rating':
      return [desc(averageRating), desc(reviewCount), ...stableOrder];
    case 'popular':
      return [desc(reviewCount), ...stableOrder];
    case 'price_asc':
      return [asc(productVariantsTable.price), ...stableOrder];
    case 'price_desc':
      return [desc(productVariantsTable.price), ...stableOrder];
    default:
      return stableOrder;
  }
}

export async function readPublicShopProducts(
  db: DrizzleService,
  shopId: string,
  query: ListPublicShopProductsQueryDto,
  lang: string,
) {
  const { page, limit, search, sort } = query;
  const offset = (page - 1) * limit;

  const baseWhere = and(
    eq(productsTable.shopId, shopId),
    eq(productsTable.status, 'ACTIVE'),
    eq(productsTable.productType, 'plant'),
    search?.trim()
      ? or(
          ilike(productsTable.slug, `%${search.trim()}%`),
          sql`exists (
            select 1 from ${productTranslationsTable}
            where ${productTranslationsTable.productId} = ${productsTable.id}
            and ${productTranslationsTable.name} ilike ${`%${search.trim()}%`}
          )`,
        )
      : undefined,
  );

  const [{ total }] = await db.client
    .select({ total: count() })
    .from(productsTable)
    .where(baseWhere);

  // Aggregate approved reviews for this shop before applying pagination.
  const reviewStats = db.client
    .select({
      productId: reviewsTable.productId,
      avg: sql<string>`avg(${reviewsTable.rating})`.as('average_rating'),
      cnt: count().as('review_count'),
    })
    .from(reviewsTable)
    .innerJoin(productsTable, eq(productsTable.id, reviewsTable.productId))
    .where(
      and(
        baseWhere,
        eq(reviewsTable.status, ReviewStatusEnum.APPROVED),
        eq(reviewsTable.isRemovedByAdmin, false),
      ),
    )
    .groupBy(reviewsTable.productId)
    .as('review_stats');
  const averageRating = sql<number>`coalesce(${reviewStats.avg}, 0)`.mapWith(
    Number,
  );
  const reviewCount = sql<number>`coalesce(${reviewStats.cnt}, 0)`.mapWith(
    Number,
  );
  const orderBy = publicShopProductOrder(sort, averageRating, reviewCount);

  const rows = await db.client
    .select({
      id: productsTable.id,
      slug: productsTable.slug,
      productType: productsTable.productType,
      name: productTranslationsTable.name,
      price: productVariantsTable.price,
      availableQuantity: productVariantsTable.availableQuantity,
      stockStatus: productVariantsTable.stockStatus,
      thumbnailUrl: mediaTable.url,
      createdAt: productsTable.createdAt,
      averageRating,
      reviewCount,
    })
    .from(productsTable)
    .leftJoin(
      productTranslationsTable,
      and(
        eq(productTranslationsTable.productId, productsTable.id),
        eq(productTranslationsTable.locale, lang),
      ),
    )
    .leftJoin(
      productVariantsTable,
      and(
        eq(productVariantsTable.productId, productsTable.id),
        eq(productVariantsTable.isBase, true),
      ),
    )
    .leftJoin(mediaTable, eq(mediaTable.id, productsTable.thumbnailId))
    .leftJoin(reviewStats, eq(reviewStats.productId, productsTable.id))
    .where(baseWhere)
    .orderBy(...orderBy)
    .limit(limit)
    .offset(offset);

  return { rows, total };
}
