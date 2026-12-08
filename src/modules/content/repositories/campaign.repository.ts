import { Injectable } from '@nestjs/common';
import {
  and,
  asc,
  count,
  desc,
  eq,
  gte,
  ilike,
  inArray,
  lte,
  or,
  sql,
  type SQL,
} from 'drizzle-orm';
import { DrizzleService } from '@/_db/drizzle/drizzle.service';
import { DrizzleTx } from '@/_db/drizzle/types';
import {
  shopCampaignProductsTable,
  shopCampaignsTable,
  shopCampaignTranslationsTable,
} from '@/_db/drizzle/schema/shop';
import {
  ProductStatusEnum,
  ShopContentModerationStatusEnum,
  ShopStatusEnum,
} from '@/_db/drizzle/enum';
import { shopTable } from '@/_db/drizzle/schema/shop';
import type { CheckSellerSubscriptionQuery } from '@/modules/subscription/application/queries/check-seller-subscription.query';
import { paginate } from '@/libs/utils/pagination.util';
import { resolveTranslation } from '@/libs/utils/resolve-translation.util';
import { mapPublicShopCampaign } from '../mappers/public-shop-campaign.mapper';
import { productsTable } from '@/_db/drizzle/schema';
import { slugifyShopContentName } from '@/libs/utils/slugify-shop-content.util';
import type {
  AdminCampaignListQuery,
  CampaignTranslationInput,
  SellerCampaignListQuery,
} from './campaign.repository.types';
import { CAMPAIGN_LOCALES } from './campaign.repository.types';

export type {
  AdminCampaignListQuery,
  CampaignTranslationInput,
  SellerCampaignListQuery,
} from './campaign.repository.types';

export function buildCampaignFeedEntitlementCondition(
  subscription: Pick<CheckSellerSubscriptionQuery, 'shopHasActiveEntitlement'>,
  now: Date,
): SQL {
  return subscription.shopHasActiveEntitlement(shopTable.id, now);
}

@Injectable()
export class CampaignRepository {
  constructor(private readonly db: DrizzleService) {}

  async lockShop(shopId: string, tx: DrizzleTx) {
    const [shop] = await tx
      .select()
      .from(shopTable)
      .where(eq(shopTable.id, shopId))
      .for('update');
    return shop;
  }

  async lockCampaign(campaignId: string, tx: DrizzleTx, shopId?: string) {
    const [campaign] = await tx
      .select({ id: shopCampaignsTable.id })
      .from(shopCampaignsTable)
      .where(
        and(
          eq(shopCampaignsTable.id, campaignId),
          shopId ? eq(shopCampaignsTable.shopId, shopId) : undefined,
        ),
      )
      .for('update');
    return campaign;
  }

  async listByShopId(shopId: string, query: SellerCampaignListQuery) {
    const { page, limit, search, moderationStatus, sortOrder = 'desc' } = query;
    const offset = (page - 1) * limit;

    const conditions: SQL[] = [eq(shopCampaignsTable.shopId, shopId)];
    if (moderationStatus) {
      conditions.push(
        eq(
          shopCampaignsTable.moderationStatus,
          moderationStatus as (typeof ShopContentModerationStatusEnum)[keyof typeof ShopContentModerationStatusEnum],
        ),
      );
    }
    if (search?.trim()) {
      const term = `%${search.trim()}%`;
      conditions.push(
        or(
          ilike(shopCampaignsTable.slug, term),
          sql`exists (
            select 1 from ${shopCampaignTranslationsTable}
            where ${shopCampaignTranslationsTable.campaignId} = ${shopCampaignsTable.id}
            and ${shopCampaignTranslationsTable.title} ilike ${term}
          )`,
        )!,
      );
    }

    const where = and(...conditions);
    const order =
      sortOrder === 'asc'
        ? asc(shopCampaignsTable.createdAt)
        : desc(shopCampaignsTable.createdAt);

    const [rows, totalResult] = await Promise.all([
      this.db.client.query.shopCampaignsTable.findMany({
        where,
        orderBy: order,
        limit,
        offset,
        with: {
          translations: true,
          banner: true,
          products: true,
        },
      }),
      this.db.client
        .select({ total: count() })
        .from(shopCampaignsTable)
        .where(where),
    ]);

    const total = totalResult[0]?.total ?? 0;
    return {
      data: rows,
      meta: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit) || 1,
      },
    };
  }

  findByIdForShop(shopId: string, campaignId: string, tx?: DrizzleTx) {
    const executor = this.db.getExecutor(tx);
    return executor.query.shopCampaignsTable.findFirst({
      where: and(
        eq(shopCampaignsTable.id, campaignId),
        eq(shopCampaignsTable.shopId, shopId),
      ),
      with: {
        translations: true,
        banner: true,
        products: { with: { product: { with: { translations: true } } } },
      },
    });
  }

  findApprovedByShopSlug(shopId: string, campaignSlug: string, tx?: DrizzleTx) {
    const executor = this.db.getExecutor(tx);
    return executor.query.shopCampaignsTable.findFirst({
      where: and(
        eq(shopCampaignsTable.shopId, shopId),
        eq(shopCampaignsTable.slug, campaignSlug),
        eq(
          shopCampaignsTable.moderationStatus,
          ShopContentModerationStatusEnum.APPROVED,
        ),
      ),
      with: {
        translations: true,
        banner: true,
        products: {
          with: {
            product: {
              with: { translations: true, thumbnail: true, variants: true },
            },
          },
        },
      },
    });
  }

  listApprovedByShopId(shopId: string) {
    return this.db.client.query.shopCampaignsTable.findMany({
      where: and(
        eq(shopCampaignsTable.shopId, shopId),
        eq(
          shopCampaignsTable.moderationStatus,
          ShopContentModerationStatusEnum.APPROVED,
        ),
      ),
      orderBy: desc(shopCampaignsTable.startDate),
      with: { translations: true, banner: true, products: true },
    });
  }

  async listAdmin(query: AdminCampaignListQuery) {
    const { page, limit, search, moderationStatus } = query;
    const offset = (page - 1) * limit;
    const conditions: SQL[] = [];

    if (moderationStatus) {
      conditions.push(
        eq(
          shopCampaignsTable.moderationStatus,
          moderationStatus as (typeof ShopContentModerationStatusEnum)[keyof typeof ShopContentModerationStatusEnum],
        ),
      );
    } else {
      conditions.push(
        eq(
          shopCampaignsTable.moderationStatus,
          ShopContentModerationStatusEnum.PENDING,
        ),
      );
    }

    if (search?.trim()) {
      const term = `%${search.trim()}%`;
      conditions.push(
        or(
          ilike(shopCampaignsTable.slug, term),
          sql`exists (
            select 1 from ${shopCampaignTranslationsTable}
            where ${shopCampaignTranslationsTable.campaignId} = ${shopCampaignsTable.id}
            and ${shopCampaignTranslationsTable.title} ilike ${term}
          )`,
        )!,
      );
    }

    const where = and(...conditions);
    const [rows, totalResult] = await Promise.all([
      this.db.client.query.shopCampaignsTable.findMany({
        where,
        orderBy: asc(shopCampaignsTable.createdAt),
        limit,
        offset,
        with: {
          translations: true,
          banner: true,
          shop: { with: { translations: true } },
        },
      }),
      this.db.client
        .select({ total: count() })
        .from(shopCampaignsTable)
        .where(where),
    ]);

    const total = totalResult[0]?.total ?? 0;
    return {
      data: rows,
      meta: { page, limit, total, totalPages: Math.ceil(total / limit) || 1 },
    };
  }

  findByIdForAdmin(campaignId: string, tx?: DrizzleTx) {
    return this.db.getExecutor(tx).query.shopCampaignsTable.findFirst({
      where: eq(shopCampaignsTable.id, campaignId),
      with: {
        translations: true,
        banner: true,
        products: { with: { product: { with: { translations: true } } } },
        shop: { with: { translations: true } },
      },
    });
  }

  countApprovedByShopId(shopId: string) {
    return this.db.client
      .select({ total: count() })
      .from(shopCampaignsTable)
      .where(
        and(
          eq(shopCampaignsTable.shopId, shopId),
          eq(
            shopCampaignsTable.moderationStatus,
            ShopContentModerationStatusEnum.APPROVED,
          ),
        ),
      );
  }

  async slugExists(
    shopId: string,
    slug: string,
    excludeId?: string,
    tx?: DrizzleTx,
  ) {
    const executor = this.db.getExecutor(tx);
    const row = await executor.query.shopCampaignsTable.findFirst({
      where: and(
        eq(shopCampaignsTable.shopId, shopId),
        eq(shopCampaignsTable.slug, slug),
      ),
      columns: { id: true },
    });
    if (!row) return false;
    if (excludeId && row.id === excludeId) return false;
    return true;
  }

  async generateUniqueSlug(
    shopId: string,
    baseName: string,
    tx?: DrizzleTx,
  ): Promise<string> {
    const base = slugifyShopContentName(baseName) || 'campaign';
    let candidate = base;
    let suffix = 2;
    while (await this.slugExists(shopId, candidate, undefined, tx)) {
      candidate = `${base}-${suffix}`;
      suffix += 1;
    }
    return candidate;
  }

  async createCampaign(
    data: typeof shopCampaignsTable.$inferInsert,
    translations: CampaignTranslationInput,
    productIds: string[],
    tx?: DrizzleTx,
  ) {
    const run = async (executor: DrizzleTx) => {
      const [campaign] = await executor
        .insert(shopCampaignsTable)
        .values(data)
        .returning();

      await this.upsertTranslations(campaign.id, translations, executor);
      if (productIds.length > 0) {
        await this.replaceProducts(campaign.id, productIds, executor);
      }

      return this.findByIdForShop(data.shopId, campaign.id, executor);
    };

    if (tx) return run(tx);
    return this.db.transaction(run);
  }

  async updateCampaign(
    shopId: string,
    campaignId: string,
    data: Partial<typeof shopCampaignsTable.$inferInsert>,
    translations?: Partial<CampaignTranslationInput>,
    productIds?: string[],
    tx?: DrizzleTx,
  ) {
    const run = async (executor: DrizzleTx) => {
      if (!(await this.lockCampaign(campaignId, executor, shopId))) {
        return undefined;
      }
      if (Object.values(data).some((value) => value !== undefined)) {
        await executor
          .update(shopCampaignsTable)
          .set(data)
          .where(eq(shopCampaignsTable.id, campaignId));
      }

      if (translations) {
        await this.upsertTranslations(campaignId, translations, executor);
      }
      if (productIds !== undefined) {
        await this.replaceProducts(campaignId, productIds, executor);
      }

      return this.findByIdForShop(shopId, campaignId, executor);
    };

    if (tx) return run(tx);
    return this.db.transaction(run);
  }

  async upsertTranslations(
    campaignId: string,
    translations: Partial<CampaignTranslationInput>,
    tx: DrizzleTx,
  ) {
    for (const locale of CAMPAIGN_LOCALES) {
      const t = translations[locale];
      if (!t) continue;
      await tx
        .insert(shopCampaignTranslationsTable)
        .values({
          campaignId,
          locale,
          title: t.title,
          description: t.description ?? null,
        })
        .onConflictDoUpdate({
          target: [
            shopCampaignTranslationsTable.campaignId,
            shopCampaignTranslationsTable.locale,
          ],
          set: {
            title: t.title,
            description: t.description ?? null,
          },
        });
    }
  }

  async replaceProducts(
    campaignId: string,
    productIds: string[],
    tx: DrizzleTx,
  ) {
    await tx
      .delete(shopCampaignProductsTable)
      .where(eq(shopCampaignProductsTable.campaignId, campaignId));

    if (productIds.length === 0) return;

    await tx
      .insert(shopCampaignProductsTable)
      .values(productIds.map((productId) => ({ campaignId, productId })));
  }

  async deleteCampaign(shopId: string, campaignId: string, tx?: DrizzleTx) {
    return this.db
      .getExecutor(tx)
      .delete(shopCampaignsTable)
      .where(
        and(
          eq(shopCampaignsTable.id, campaignId),
          eq(shopCampaignsTable.shopId, shopId),
        ),
      )
      .returning();
  }

  async validateProductIdsForShop(
    shopId: string,
    productIds: string[],
    tx?: DrizzleTx,
  ) {
    if (productIds.length === 0) return true;
    const executor = this.db.getExecutor(tx);
    const rows = await executor
      .select({ id: productsTable.id })
      .from(productsTable)
      .where(
        and(
          eq(productsTable.shopId, shopId),
          inArray(productsTable.id, productIds),
          eq(productsTable.status, ProductStatusEnum.ACTIVE),
        ),
      )
      .orderBy(asc(productsTable.id))
      .for('share');
    return rows.length === productIds.length;
  }

  async updateSellerModerationStatus(
    shopId: string,
    campaignId: string,
    status:
      | typeof ShopContentModerationStatusEnum.PENDING
      | typeof ShopContentModerationStatusEnum.ARCHIVED,
    tx: DrizzleTx,
  ) {
    const [updated] = await tx
      .update(shopCampaignsTable)
      .set({
        moderationStatus: status,
        rejectedReason:
          status === ShopContentModerationStatusEnum.PENDING ? null : undefined,
      })
      .where(
        and(
          eq(shopCampaignsTable.id, campaignId),
          eq(shopCampaignsTable.shopId, shopId),
        ),
      )
      .returning();
    return updated;
  }

  async updateModerationStatus(
    campaignId: string,
    status: (typeof ShopContentModerationStatusEnum)[keyof typeof ShopContentModerationStatusEnum],
    fields?: {
      rejectedReason?: string | null;
      moderatedByAdminId?: string | null;
      moderatedAt?: Date | null;
    },
    tx?: DrizzleTx,
  ) {
    const [updated] = await this.db
      .getExecutor(tx)
      .update(shopCampaignsTable)
      .set({
        moderationStatus: status,
        rejectedReason: fields?.rejectedReason,
        moderatedByAdminId: fields?.moderatedByAdminId,
        moderatedAt: fields?.moderatedAt,
      })
      .where(eq(shopCampaignsTable.id, campaignId))
      .returning();
    return updated;
  }

  /**
   * Cross-shop approved campaigns in the active date window (public feed).
   * Caller supplies shop entitlement filter (subscription).
   */
  async listPublicFeedPage(
    params: {
      page: number;
      limit: number;
      now: Date;
      shopEntitlementCondition: SQL;
    },
    lang: string,
  ) {
    const { page, limit, now, shopEntitlementCondition } = params;
    const offset = (page - 1) * limit;

    const feedWhere = and(
      eq(
        shopCampaignsTable.moderationStatus,
        ShopContentModerationStatusEnum.APPROVED,
      ),
      lte(shopCampaignsTable.startDate, now),
      gte(shopCampaignsTable.endDate, now),
      eq(shopTable.status, ShopStatusEnum.ACTIVE),
      shopEntitlementCondition,
    );

    const [{ total }] = await this.db.client
      .select({ total: count() })
      .from(shopCampaignsTable)
      .innerJoin(shopTable, eq(shopCampaignsTable.shopId, shopTable.id))
      .where(feedWhere);

    const idRows = await this.db.client
      .select({
        campaignId: shopCampaignsTable.id,
        shopId: shopTable.id,
        shopSlug: shopTable.slug,
      })
      .from(shopCampaignsTable)
      .innerJoin(shopTable, eq(shopCampaignsTable.shopId, shopTable.id))
      .where(feedWhere)
      .orderBy(asc(shopCampaignsTable.endDate), asc(shopCampaignsTable.id))
      .limit(limit)
      .offset(offset);

    if (idRows.length === 0) {
      return paginate([], Number(total), page, limit);
    }

    const campaignIds = idRows.map((r) => r.campaignId);
    const shopIds = [...new Set(idRows.map((r) => r.shopId))];

    const [campaignRows, shopRows] = await Promise.all([
      this.db.client.query.shopCampaignsTable.findMany({
        where: inArray(shopCampaignsTable.id, campaignIds),
        with: { translations: true, banner: true, products: true },
      }),
      this.db.client.query.shopTable.findMany({
        where: inArray(shopTable.id, shopIds),
        with: { translations: true },
      }),
    ]);

    const campaignById = new Map(campaignRows.map((c) => [c.id, c]));
    const shopById = new Map(shopRows.map((s) => [s.id, s]));

    const data = idRows.map((row) => {
      const campaign = campaignById.get(row.campaignId);
      const shop = shopById.get(row.shopId);
      if (!campaign || !shop) {
        throw new Error('Campaign feed row missing joined data');
      }
      const shopTranslation = resolveTranslation(shop.translations, lang);
      const base = mapPublicShopCampaign(campaign, lang);
      return {
        shopSlug: row.shopSlug,
        shopName: shopTranslation?.name ?? row.shopSlug,
        campaign: base,
      };
    });

    return paginate(data, Number(total), page, limit);
  }
}
