import { readSellerPlantPage } from '../../repositories/seller-plant-list.read';
import { readPublicPlantDetails } from '../../repositories/public-plant-list.read';
import { HttpStatus, Injectable } from '@nestjs/common';
import { I18nService } from 'nestjs-i18n';
import { CustomException } from '@/libs/exceptions/custom.exception';
import { ErrorCode } from '@/libs/modules/response/dto/error.schema';
import { paginate } from '@/libs/utils/pagination.util';
import { mapVariantStockToApi } from '../../mappers/variant-stock.mapper';
import { ShopQueryService } from '@/modules/shop/application/queries';
import { DrizzleService } from '@/_db/drizzle/drizzle.service';
import { ListPlantsQueryDto } from '../../controllers/dto/list-plants-query.dto';

export type PlantListItem = {
  id: string;
  slug: string;
  status: string;
  thumbnail: { id: string; url: string } | null;
  name: string | null;
  shortDescription: string | null;
  price: string | null;
  inventoryCount: number;
  category: { id: string; slug: string; name: string | null } | null;
  tags: { id: string; slug: string; name: string | null }[];
  createdAt: Date;
  updatedAt: Date;
};

@Injectable()
export class ListSellerPlantsQuery {
  constructor(
    private readonly db: DrizzleService,
    private readonly shopQueryService: ShopQueryService,
    private readonly i18n: I18nService,
  ) {}

  async execute(
    userId: string,
    query: ListPlantsQueryDto,
    lang: string = 'en',
  ) {
    const shop = await this.resolveShop(userId, lang);
    return this.executeForShop(shop.id, query, lang);
  }

  async executeForShop(
    shopId: string,
    query: ListPlantsQueryDto,
    lang: string = 'en',
  ) {
    const { page, limit } = query;
    const { total, rows } = await readSellerPlantPage(
      this.db,
      shopId,
      query,
      lang,
    );

    if (rows.length === 0) {
      return paginate<PlantListItem>([], Number(total), page, limit);
    }

    const plantDetails = await readPublicPlantDetails(
      this.db,
      rows.map((row) => row.productId),
    );

    const plantDetailMap = new Map(plantDetails.map((d) => [d.productId, d]));

    const result: PlantListItem[] = rows.map((row) => {
      const plantDetail = plantDetailMap.get(row.productId);
      const catTrans = plantDetail?.category?.translations?.find(
        (t) => t.locale === lang,
      );

      const tags =
        plantDetail?.tags?.map((pt) => {
          const tagTrans = pt.tag?.translations?.find((t) => t.locale === lang);
          return {
            id: pt.tag.id,
            slug: pt.tag.slug,
            name: tagTrans?.name ?? null,
          };
        }) ?? [];

      const stock = mapVariantStockToApi(
        row.availableQuantity,
        row.stockStatus,
      );

      return {
        id: row.productId,
        slug: row.slug,
        status: row.status,
        thumbnail:
          row.thumbnailId && row.thumbnailUrl
            ? { id: row.thumbnailId, url: row.thumbnailUrl }
            : null,
        name: row.name ?? null,
        shortDescription: row.shortDescription ?? null,
        price: row.price ?? null,
        inventoryCount: stock.inventoryCount,
        category: plantDetail?.category
          ? {
              id: plantDetail.category.id,
              slug: plantDetail.category.slug,
              name: catTrans?.name ?? null,
            }
          : null,
        tags,
        createdAt: row.createdAt,
        updatedAt: row.updatedAt,
      };
    });

    return paginate(result, Number(total), page, limit);
  }

  private async resolveShop(userId: string, lang: string) {
    const shop = await this.shopQueryService.getShopByOwnerId(userId);
    if (!shop) {
      throw new CustomException({
        message: this.i18n.t('message.error.shopNotFound', { lang }),
        statusCode: HttpStatus.NOT_FOUND,
        errorCode: ErrorCode.NOT_FOUND,
      });
    }
    return shop;
  }
}
