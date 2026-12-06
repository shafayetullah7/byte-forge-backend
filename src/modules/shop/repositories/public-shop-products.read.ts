import {
  and,
  asc,
  count,
  desc,
  eq,
  ilike,
  inArray,
  or,
  sql,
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

  const orderBy =
    sort === 'price_asc'
      ? [asc(productVariantsTable.price)]
      : sort === 'price_desc'
        ? [desc(productVariantsTable.price)]
        : [desc(productsTable.createdAt)];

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
    .where(baseWhere)
    .orderBy(...orderBy)
    .limit(limit)
    .offset(offset);

  const productIds = rows.map((r) => r.id);
  const reviewStats = productIds.length
    ? await db.client
        .select({
          productId: reviewsTable.productId,
          avg: sql<string>`coalesce(avg(${reviewsTable.rating}), 0)`,
          cnt: count(),
        })
        .from(reviewsTable)
        .where(
          and(
            inArray(reviewsTable.productId, productIds),
            eq(reviewsTable.status, ReviewStatusEnum.APPROVED),
            eq(reviewsTable.isRemovedByAdmin, false),
          ),
        )
        .groupBy(reviewsTable.productId)
    : [];

  const reviewMap = new Map(
    reviewStats.map((r) => [
      r.productId,
      { avg: Number(r.avg), cnt: Number(r.cnt) },
    ]),
  );

  return { rows, total, reviewMap };
}
