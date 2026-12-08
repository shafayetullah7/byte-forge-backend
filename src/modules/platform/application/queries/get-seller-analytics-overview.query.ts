import { Injectable } from '@nestjs/common';
import { ContentQueryService } from '@/modules/content/application/queries/content.query';
import { ShopFollowerCountQuery } from '@/modules/shop/application/queries/shop-follower-count.query';
import { resolveTranslation } from '@/libs/utils/resolve-translation.util';
import { SellerAnalyticsRepository } from '../../repositories';

@Injectable()
export class GetSellerAnalyticsOverviewQuery {
  constructor(
    private readonly sellerAnalyticsRepository: SellerAnalyticsRepository,
    private readonly shopFollowerCount: ShopFollowerCountQuery,
    private readonly contentQueryService: ContentQueryService,
  ) {}

  async execute(shopId: string, lang: string) {
    const until = new Date();
    const since = new Date(until.getTime() - 30 * 24 * 60 * 60 * 1000);

    const [
      orderMetrics,
      topProductRows,
      followerCount,
      [campaignCountRow],
      [articleCountRow],
    ] = await Promise.all([
      this.sellerAnalyticsRepository.getOrdersLast30Days(shopId, since, until),
      this.sellerAnalyticsRepository.getTopProducts(shopId, since, until),
      this.shopFollowerCount.execute(shopId),
      this.contentQueryService.countApprovedCampaignsByShopId(shopId),
      this.contentQueryService.countApprovedArticlesByShopId(shopId),
    ]);

    const productIds = topProductRows.map((row) => row.productId);
    const products = await this.sellerAnalyticsRepository.findProducts(
      shopId,
      productIds,
    );
    const productMap = new Map(
      products.map((product) => [product.id, product]),
    );

    const topProducts = topProductRows.map((row) => {
      const product = productMap.get(row.productId);
      const translation = resolveTranslation(product?.translations, lang);

      return {
        productId: row.productId,
        name: translation?.name ?? row.productName,
        slug: product?.slug ?? null,
        unitsSold: row.unitsSold,
        revenue: row.revenue ?? '0.00',
        thumbnail: product?.thumbnail
          ? { id: product.thumbnail.id, url: product.thumbnail.url }
          : null,
      };
    });

    return {
      ordersLast30Days: orderMetrics,
      topProducts,
      followerCount,
      publishedCampaignsCount: campaignCountRow?.total ?? 0,
      publishedArticlesCount: articleCountRow?.total ?? 0,
    };
  }
}
