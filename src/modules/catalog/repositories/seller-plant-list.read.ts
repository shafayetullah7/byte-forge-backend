import type { DrizzleService } from '@/_db/drizzle/drizzle.service';
import type { ListPlantsQueryDto } from '../controllers/dto/list-plants-query.dto';
import {
  plantDetailsTagsTable,
  plantDetailsTable,
  productTranslationsTable,
  productVariantsTable,
  productsTable,
  mediaTable,
} from '@/_db/drizzle/schema';
import {
  and,
  count,
  eq,
  exists,
  ilike,
  inArray,
  or,
  asc,
  desc,
} from 'drizzle-orm';

export async function readSellerPlantPage(
  db: DrizzleService,
  shopId: string,
  query: ListPlantsQueryDto,
  lang: string,
) {
  const {
    page,
    limit,
    search,
    status,
    categoryId,
    tagIds,
    sortBy,
    sortOrder,
  } = query;
  const offset = (page - 1) * limit;
  const isAsc = sortOrder === 'asc';

  const baseWhere = and(
    eq(productsTable.shopId, shopId),
    eq(productsTable.productType, 'plant'),
    status ? eq(productsTable.status, status) : undefined,
    categoryId
      ? exists(
          db.client
            .select({ id: plantDetailsTable.id })
            .from(plantDetailsTable)
            .where(
              and(
                eq(plantDetailsTable.productId, productsTable.id),
                eq(plantDetailsTable.categoryId, categoryId),
              ),
            ),
        )
      : undefined,
    search
      ? or(
          ilike(productsTable.slug, `%${search}%`),
          exists(
            db.client
              .select({ id: productTranslationsTable.id })
              .from(productTranslationsTable)
              .where(
                and(
                  eq(productTranslationsTable.productId, productsTable.id),
                  ilike(productTranslationsTable.name, `%${search}%`),
                ),
              ),
          ),
        )
      : undefined,
  );

  const tagWhere =
    tagIds && tagIds.length > 0
      ? exists(
          db.client
            .select({ id: plantDetailsTagsTable.tagId })
            .from(plantDetailsTagsTable)
            .innerJoin(
              plantDetailsTable,
              eq(plantDetailsTagsTable.plantId, plantDetailsTable.id),
            )
            .where(
              and(
                eq(plantDetailsTable.productId, productsTable.id),
                inArray(plantDetailsTagsTable.tagId, tagIds),
              ),
            ),
        )
      : undefined;

  const fullWhere = tagWhere ? and(baseWhere, tagWhere) : baseWhere;

  const [{ total }] = await db.client
    .select({ total: count() })
    .from(productsTable)
    .where(fullWhere)
    .execute();

  const rows = await db.client
    .select({
      productId: productsTable.id,
      slug: productsTable.slug,
      status: productsTable.status,
      thumbnailId: productsTable.thumbnailId,
      thumbnailUrl: mediaTable.url,
      name: productTranslationsTable.name,
      shortDescription: productTranslationsTable.shortDescription,
      price: productVariantsTable.price,
      availableQuantity: productVariantsTable.availableQuantity,
      stockStatus: productVariantsTable.stockStatus,
      createdAt: productsTable.createdAt,
      updatedAt: productsTable.updatedAt,
    })
    .from(productsTable)
    .leftJoin(mediaTable, eq(mediaTable.id, productsTable.thumbnailId))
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
    .where(fullWhere)
    .orderBy(() => {
      switch (sortBy) {
        case 'name':
          return isAsc
            ? asc(productTranslationsTable.name)
            : desc(productTranslationsTable.name);
        case 'price':
          return isAsc
            ? asc(productVariantsTable.price)
            : desc(productVariantsTable.price);
        case 'inventory':
          return isAsc
            ? asc(productVariantsTable.availableQuantity)
            : desc(productVariantsTable.availableQuantity);
        case 'updatedAt':
          return isAsc
            ? asc(productsTable.updatedAt)
            : desc(productsTable.updatedAt);
        case 'createdAt':
        default:
          return isAsc
            ? asc(productsTable.createdAt)
            : desc(productsTable.createdAt);
      }
    })
    .limit(limit)
    .offset(offset);

  return { total, rows };
}
