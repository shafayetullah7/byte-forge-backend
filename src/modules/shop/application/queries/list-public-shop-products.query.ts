import { Injectable, NotFoundException } from '@nestjs/common';
import { DrizzleService } from '@/_db/drizzle/drizzle.service';
import { ShopStatusEnum } from '@/_db/drizzle/enum';
import {
  findPublicShopBySlug,
  readPublicShopProducts,
} from '../../repositories/public-shop-products.read';
import { paginate } from '@/libs/utils/pagination.util';
import { mapVariantStockToApi } from '@/modules/catalog/mappers/variant-stock.mapper';
import type { ListPublicShopProductsQueryDto } from '../../controllers/dto/list-public-shop-products-query.dto';
import { CheckSellerSubscriptionQuery } from '@/modules/subscription/application/queries/check-seller-subscription.query';

export type PublicShopProductDto = {
  id: string;
  slug: string;
  name: string;
  price: number;
  compareAtPrice: number | null;
  thumbnailUrl: string | null;
  rating: number;
  reviewCount: number;
  soldCount: number;
  inStock: boolean;
  productType: string;
  isFeatured: boolean;
};

@Injectable()
export class ListPublicShopProductsQuery {
  constructor(
    private readonly db: DrizzleService,
    private readonly checkSellerSubscription: CheckSellerSubscriptionQuery,
  ) {}

  private async assertPublicShop(slug: string) {
    const shop = await findPublicShopBySlug(this.db, slug);

    if (!shop || shop.status !== ShopStatusEnum.ACTIVE) {
      throw new NotFoundException('Shop not found');
    }

    return shop;
  }

  async execute(
    slug: string,
    query: ListPublicShopProductsQueryDto,
    lang: string = 'en',
  ) {
    const shop = await this.assertPublicShop(slug);
    const entitlement = await this.checkSellerSubscription.execute(shop.id);

    if (!entitlement.active) {
      return paginate<PublicShopProductDto>([], 0, query.page, query.limit);
    }

    const { page, limit, sort } = query;
    const { rows, total, reviewMap } = await readPublicShopProducts(
      this.db,
      shop.id,
      query,
      lang,
    );

    const data: PublicShopProductDto[] = rows.map((row) => {
      const reviews = reviewMap.get(row.id) ?? { avg: 0, cnt: 0 };
      const stock = mapVariantStockToApi(
        row.availableQuantity,
        row.stockStatus,
      );
      return {
        id: row.id,
        slug: row.slug,
        name: row.name ?? row.slug,
        price: Number(row.price ?? 0),
        compareAtPrice: null,
        thumbnailUrl: row.thumbnailUrl ?? null,
        rating: reviews.avg,
        reviewCount: reviews.cnt,
        soldCount: 0,
        inStock: stock.inStock,
        productType: row.productType,
        isFeatured: false,
      };
    });

    if (sort === 'rating') {
      data.sort((a, b) => b.rating - a.rating);
    } else if (sort === 'popular') {
      data.sort((a, b) => b.reviewCount - a.reviewCount);
    }

    return paginate(data, total, page, limit);
  }
}
