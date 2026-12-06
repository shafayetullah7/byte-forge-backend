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
  gte,
  lte,
  gt,
  sql,
} from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import type { DrizzleService } from '@/_db/drizzle/drizzle.service';
import {
  productsTable,
  productTranslationsTable,
  productVariantsTable,
  plantDetailsTable,
  plantDetailsTagsTable,
  mediaTable,
} from '@/_db/drizzle/schema';
import { shopTable, shopTranslationsTable } from '@/_db/drizzle/schema/shop';
import type { ListPublicPlantsQueryDto } from '../../controllers/dto/list-public-plants-query.dto';
import type { CheckSellerSubscriptionQuery } from '@/modules/subscription/application/queries/check-seller-subscription.query';
import {
  CareDifficultyEnum,
  LightRequirementEnum,
  WateringFrequencyEnum,
  HumidityLevelEnum,
  GrowthRateEnum,
} from '@/_db/drizzle/enum';

const shopLogoMedia = alias(mediaTable, 'shop_logo_media');

function buildPublicPlantWhere(
  db: DrizzleService,
  checkSellerSubscription: CheckSellerSubscriptionQuery,
  query: ListPublicPlantsQueryDto,
) {
  const {
    search,
    categoryId,
    tagIds,
    careDifficulty,
    lightRequirement,
    wateringFrequency,
    humidityLevel,
    growthRate,
    minPrice,
    maxPrice,
    inStockOnly,
  } = query;

  return and(
    eq(productsTable.productType, 'plant'),
    eq(productsTable.status, 'ACTIVE'),
    exists(
      db.client
        .select({ id: shopTable.id })
        .from(shopTable)
        .where(
          and(
            eq(shopTable.id, productsTable.shopId),
            eq(shopTable.status, 'ACTIVE'),
          ),
        ),
    ),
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
    careDifficulty
      ? exists(
          db.client
            .select({ id: plantDetailsTable.id })
            .from(plantDetailsTable)
            .where(
              and(
                eq(plantDetailsTable.productId, productsTable.id),
                eq(
                  plantDetailsTable.careDifficulty,
                  careDifficulty as (typeof CareDifficultyEnum)[keyof typeof CareDifficultyEnum],
                ),
              ),
            ),
        )
      : undefined,
    lightRequirement
      ? exists(
          db.client
            .select({ id: plantDetailsTable.id })
            .from(plantDetailsTable)
            .where(
              and(
                eq(plantDetailsTable.productId, productsTable.id),
                eq(
                  plantDetailsTable.lightRequirement,
                  lightRequirement as (typeof LightRequirementEnum)[keyof typeof LightRequirementEnum],
                ),
              ),
            ),
        )
      : undefined,
    wateringFrequency
      ? exists(
          db.client
            .select({ id: plantDetailsTable.id })
            .from(plantDetailsTable)
            .where(
              and(
                eq(plantDetailsTable.productId, productsTable.id),
                eq(
                  plantDetailsTable.wateringFrequency,
                  wateringFrequency as (typeof WateringFrequencyEnum)[keyof typeof WateringFrequencyEnum],
                ),
              ),
            ),
        )
      : undefined,
    humidityLevel
      ? exists(
          db.client
            .select({ id: plantDetailsTable.id })
            .from(plantDetailsTable)
            .where(
              and(
                eq(plantDetailsTable.productId, productsTable.id),
                eq(
                  plantDetailsTable.humidityLevel,
                  humidityLevel as (typeof HumidityLevelEnum)[keyof typeof HumidityLevelEnum],
                ),
              ),
            ),
        )
      : undefined,
    growthRate
      ? exists(
          db.client
            .select({ id: plantDetailsTable.id })
            .from(plantDetailsTable)
            .where(
              and(
                eq(plantDetailsTable.productId, productsTable.id),
                eq(
                  plantDetailsTable.growthRate,
                  growthRate as (typeof GrowthRateEnum)[keyof typeof GrowthRateEnum],
                ),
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
          exists(
            db.client
              .select({ id: plantDetailsTable.id })
              .from(plantDetailsTable)
              .where(
                and(
                  eq(plantDetailsTable.productId, productsTable.id),
                  or(
                    ilike(plantDetailsTable.scientificName, `%${search}%`),
                    ilike(plantDetailsTable.commonNames, `%${search}%`),
                  ),
                ),
              ),
          ),
          exists(
            db.client
              .select({ id: productTranslationsTable.id })
              .from(productTranslationsTable)
              .where(
                and(
                  eq(productTranslationsTable.productId, productsTable.id),
                  ilike(
                    productTranslationsTable.shortDescription,
                    `%${search}%`,
                  ),
                ),
              ),
          ),
        )
      : undefined,
    tagIds && tagIds.length > 0
      ? exists(
          db.client
            .select({ count: count() })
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
            )
            .having(sql`count(*) = ${tagIds.length}`),
        )
      : undefined,
    minPrice !== undefined
      ? exists(
          db.client
            .select({ id: productVariantsTable.id })
            .from(productVariantsTable)
            .where(
              and(
                eq(productVariantsTable.productId, productsTable.id),
                eq(productVariantsTable.isBase, true),
                gte(productVariantsTable.price, String(minPrice)),
              ),
            ),
        )
      : undefined,
    maxPrice !== undefined
      ? exists(
          db.client
            .select({ id: productVariantsTable.id })
            .from(productVariantsTable)
            .where(
              and(
                eq(productVariantsTable.productId, productsTable.id),
                eq(productVariantsTable.isBase, true),
                lte(productVariantsTable.price, String(maxPrice)),
              ),
            ),
        )
      : undefined,
    inStockOnly
      ? exists(
          db.client
            .select({ id: productVariantsTable.id })
            .from(productVariantsTable)
            .where(
              and(
                eq(productVariantsTable.productId, productsTable.id),
                eq(productVariantsTable.isBase, true),
                gt(productVariantsTable.availableQuantity, 0),
              ),
            ),
        )
      : undefined,
    checkSellerSubscription.shopHasActiveEntitlement(
      productsTable.shopId,
    ),
  );
}

export async function readPublicPlantPage(
  db: DrizzleService,
  checkSellerSubscription: CheckSellerSubscriptionQuery,
  query: ListPublicPlantsQueryDto,
  lang: string,
) {
  const { page, limit, sortBy, sortOrder } = query;
  const offset = (page - 1) * limit;
  const isAsc = sortOrder === 'asc';
  const baseWhere = buildPublicPlantWhere(db, checkSellerSubscription, query);

  const [{ total }] = await db.client
    .select({ total: count() })
    .from(productsTable)
    .where(baseWhere)
    .execute();

  const rows = await db.client
    .select({
      productId: productsTable.id,
      slug: productsTable.slug,
      thumbnailId: productsTable.thumbnailId,
      thumbnailUrl: mediaTable.url,
      name: productTranslationsTable.name,
      shortDescription: productTranslationsTable.shortDescription,
      scientificName: plantDetailsTable.scientificName,
      commonNames: plantDetailsTable.commonNames,
      price: productVariantsTable.price,
      availableQuantity: productVariantsTable.availableQuantity,
      stockStatus: productVariantsTable.stockStatus,
      careDifficulty: plantDetailsTable.careDifficulty,
      lightRequirement: plantDetailsTable.lightRequirement,
      wateringFrequency: plantDetailsTable.wateringFrequency,
      humidityLevel: plantDetailsTable.humidityLevel,
      growthRate: plantDetailsTable.growthRate,
      shopId: shopTable.id,
      shopSlug: shopTable.slug,
      shopName: shopTranslationsTable.name,
      shopLogoId: shopTable.logoId,
      shopLogoUrl: shopLogoMedia.url,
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
    .leftJoin(
      plantDetailsTable,
      eq(plantDetailsTable.productId, productsTable.id),
    )
    .leftJoin(shopTable, eq(shopTable.id, productsTable.shopId))
    .leftJoin(
      shopTranslationsTable,
      and(
        eq(shopTranslationsTable.shopId, shopTable.id),
        eq(shopTranslationsTable.locale, lang),
      ),
    )
    .leftJoin(shopLogoMedia, eq(shopLogoMedia.id, shopTable.logoId))
    .where(baseWhere)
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
        case 'difficulty': {
          const difficultyOrder = sql`CASE ${plantDetailsTable.careDifficulty}
            WHEN 'BEGINNER' THEN 1
            WHEN 'INTERMEDIATE' THEN 2
            WHEN 'EXPERT' THEN 3
            ELSE 4 END`;
          return isAsc ? asc(difficultyOrder) : desc(difficultyOrder);
        }
        case 'inventory':
          return isAsc
            ? asc(productVariantsTable.availableQuantity)
            : desc(productVariantsTable.availableQuantity);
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

export async function readPublicPlantDetails(
  db: DrizzleService,
  productIds: string[],
) {
  return await db.client.query.plantDetailsTable.findMany({
      where: inArray(plantDetailsTable.productId, productIds),
      with: {
        category: {
          columns: { id: true, slug: true },
          with: {
            translations: { columns: { locale: true, name: true } },
          },
        },
        tags: {
          with: {
            tag: {
              columns: { id: true, slug: true },
              with: {
                translations: {
                  columns: { locale: true, name: true },
                },
              },
            },
          },
        },
      },
    });
}
