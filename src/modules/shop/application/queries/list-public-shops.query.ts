import { Injectable } from '@nestjs/common';
import { DrizzleService } from '@/_db/drizzle/drizzle.service';
import { readPublicShopPage } from '../../repositories/public-shop-list.read';
import {
  readPublicShopMetrics,
  readShopMetrics,
} from '../../repositories/public-shop-metrics.read';
import { paginate } from '@/libs/utils/pagination.util';
import { resolveTranslation } from '@/libs/utils/resolve-translation.util';
import type { ListPublicShopsQueryDto } from '../../controllers/dto/list-public-shops-query.dto';
import { CheckSellerSubscriptionQuery } from '@/modules/subscription/application/queries/check-seller-subscription.query';

export type PublicShopListItemDto = {
  id: string;
  slug: string;
  name: string;
  tagline: string | null;
  description: string | null;
  division: string | null;
  city: string | null;
  isVerified: boolean;
  status: string;
  primaryColor: string | null;
  secondaryColor: string | null;
  accentColor: string | null;
  logo: { id: string; url: string } | null;
  banner: { id: string; url: string } | null;
  createdAt: string;
  metrics: {
    totalProducts: number;
    completedOrders: number;
    averageRating: number;
    reviewCount: number;
  };
};

@Injectable()
export class ListPublicShopsQuery {
  constructor(
    private readonly db: DrizzleService,
    private readonly checkSellerSubscription: CheckSellerSubscriptionQuery,
  ) {}

  async execute(query: ListPublicShopsQueryDto, lang: string = 'en') {
    const { page, limit, sort } = query;
    const { shops, total } = await readPublicShopPage(
      this.db,
      this.checkSellerSubscription,
      query,
    );
    const { productCounts, orderCounts, reviewStats } =
      await readPublicShopMetrics(
        this.db,
        shops.map((shop) => shop.id),
      );

    const productCountMap = new Map(
      productCounts.map((r) => [r.shopId, Number(r.value)]),
    );
    const orderCountMap = new Map(
      orderCounts.map((r) => [r.shopId, Number(r.value)]),
    );
    const reviewMap = new Map(
      reviewStats.map((r) => [
        r.shopId,
        { avg: Number(r.avg), cnt: Number(r.cnt) },
      ]),
    );

    let data: PublicShopListItemDto[] = shops.map((shop) => {
      const translation = resolveTranslation(shop.translations, lang);
      const addressTranslation = shop.shopAddressTable
        ? resolveTranslation(shop.shopAddressTable.translations ?? [], lang)
        : null;
      const reviews = reviewMap.get(shop.id) ?? { avg: 0, cnt: 0 };

      return {
        id: shop.id,
        slug: shop.slug,
        name: translation?.name ?? shop.slug,
        tagline: translation?.tagline ?? null,
        description: translation?.description ?? null,
        division: addressTranslation?.division ?? null,
        city: addressTranslation?.district ?? null,
        isVerified: shop.isVerified,
        status: shop.status,
        primaryColor: shop.primaryColor,
        secondaryColor: shop.secondaryColor,
        accentColor: shop.accentColor,
        logo: shop.logo ? { id: shop.logo.id, url: shop.logo.url } : null,
        banner: shop.banner
          ? { id: shop.banner.id, url: shop.banner.url }
          : null,
        createdAt: shop.createdAt.toISOString(),
        metrics: {
          totalProducts: productCountMap.get(shop.id) ?? 0,
          completedOrders: orderCountMap.get(shop.id) ?? 0,
          averageRating: reviews.avg,
          reviewCount: reviews.cnt,
        },
      };
    });

    if (sort === 'rating') {
      data = [...data].sort(
        (a, b) => b.metrics.averageRating - a.metrics.averageRating,
      );
    } else if (sort === 'products') {
      data = [...data].sort(
        (a, b) => b.metrics.totalProducts - a.metrics.totalProducts,
      );
    } else if (sort === 'popular') {
      data = [...data].sort((a, b) => {
        const scoreA =
          a.metrics.completedOrders * 0.4 +
          a.metrics.averageRating * 0.3 +
          a.metrics.reviewCount * 0.1;
        const scoreB =
          b.metrics.completedOrders * 0.4 +
          b.metrics.averageRating * 0.3 +
          b.metrics.reviewCount * 0.1;
        return scoreB - scoreA;
      });
    }

    return paginate(data, total, page, limit);
  }

  getShopMetrics(shopId: string) {
    return readShopMetrics(this.db, shopId);
  }
}
