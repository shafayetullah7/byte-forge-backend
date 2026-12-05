import type { DrizzleTx } from '@/libs/db/types';
import { Injectable } from '@nestjs/common';
import {
  mapStorefrontListItemForSeller,
  mapStorefrontProfileTranslations,
} from '../../mappers/storefront.mapper';
import { ShopRepository } from '../../repositories/shop.repository';
import { ShopStorefrontRepository } from '../../repositories/shop-storefront.repository';

@Injectable()
export class GetStorefrontQuery {
  constructor(
    private readonly shopRepository: ShopRepository,
    private readonly shopStorefrontRepository: ShopStorefrontRepository,
  ) {}

  async execute(shopId: string, lang: string, tx?: DrizzleTx) {
    const shop = await this.shopRepository.getShopWithTranslations(shopId, tx);
    const [whyChooseUs, valuePoints, categoriesServedEn, categoriesServedBn] =
      await Promise.all([
        this.shopStorefrontRepository.listWhyChooseUs(shopId, tx),
        this.shopStorefrontRepository.listValuePoints(shopId, tx),
        this.shopStorefrontRepository.getCategoriesServed(shopId, 'en', tx),
        this.shopStorefrontRepository.getCategoriesServed(shopId, 'bn', tx),
      ]);

    const categoriesPreview =
      lang === 'bn' ? categoriesServedBn : categoriesServedEn;

    return {
      profile: {
        translations: mapStorefrontProfileTranslations(shop?.translations),
      },
      whyChooseUs: whyChooseUs.map(mapStorefrontListItemForSeller),
      valuePoints: valuePoints.map(mapStorefrontListItemForSeller),
      categoriesServed: {
        en: categoriesServedEn,
        bn: categoriesServedBn,
        preview: categoriesPreview,
      },
    };
  }
}
