import {
  archivePlant,
  findPlantForShop,
  lockPlantRecord,
} from '../../repositories/plant-record.persistence';
import { Injectable, HttpStatus } from '@nestjs/common';
import { DrizzleService } from '@/_db/drizzle/drizzle.service';
import { ProductStatusEnum } from '@/_db/drizzle/enum';
import { I18nService } from 'nestjs-i18n';
import { CustomException } from '@/libs/exceptions/custom.exception';
import { ErrorCode } from '@/libs/modules/response/dto/error.schema';
import { ShopQueryService } from '@/modules/shop/application/queries';

@Injectable()
export class DeletePlantCommand {
  constructor(
    private readonly db: DrizzleService,
    private readonly shopQueryService: ShopQueryService,
    private readonly i18n: I18nService,
  ) {}

  async execute(userId: string, plantId: string, lang: string) {
    const shop = await this.resolveShop(userId, lang);
    return this.db.transaction(async (tx) => {
      await lockPlantRecord(plantId, shop.id, tx);
      const product = await findPlantForShop(plantId, shop.id, tx);

      if (!product) {
        throw new CustomException({
          message: this.i18n.t('message.error.plantNotFound', { lang }),
          statusCode: HttpStatus.NOT_FOUND,
          errorCode: ErrorCode.NOT_FOUND,
        });
      }

      if (product.status === ProductStatusEnum.ARCHIVED) {
        return { id: product.id, status: product.status };
      }

      return archivePlant(plantId, tx);
    });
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
