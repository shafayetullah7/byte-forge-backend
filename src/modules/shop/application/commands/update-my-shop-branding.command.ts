import { HttpStatus, Injectable } from '@nestjs/common';
import { I18nService } from 'nestjs-i18n';
import { DrizzleService } from '@/_db/drizzle/drizzle.service';
import { MediaRepository } from '@/modules/media/repositories/media.repository';
import { CustomException } from '@/libs/exceptions/custom.exception';
import { ErrorCode } from '@/libs/modules/response/dto/error.schema';
import type { UpdateBrandingDto } from '../../controllers/dto/update-branding.dto';
import {
  mapToLocalizedShopDetails,
  type LocalizedShopDetails,
} from '../../mappers/shop.mapper';
import { ShopRepository } from '../../repositories/shop.repository';

@Injectable()
export class UpdateMyShopBrandingCommand {
  constructor(
    private readonly db: DrizzleService,
    private readonly shopRepository: ShopRepository,
    private readonly mediaRepository: MediaRepository,
    private readonly i18n: I18nService,
  ) {}

  async execute(
    shopId: string,
    dto: UpdateBrandingDto,
    lang: string,
  ): Promise<LocalizedShopDetails> {
    return this.db.transaction(async (tx) => {
      const shop = await this.shopRepository.getShopById(shopId, {
        tx,
        lock: true,
      });

      if (!shop) {
        throw new CustomException({
          message: this.i18n.t('message.error.shopNotFound', { lang }),
          statusCode: HttpStatus.NOT_FOUND,
          errorCode: ErrorCode.NOT_FOUND,
        });
      }

      const mediaIds: string[] = [];
      if (dto.logoId && dto.logoId !== shop.logoId) mediaIds.push(dto.logoId);
      if (dto.bannerId && dto.bannerId !== shop.bannerId) {
        mediaIds.push(dto.bannerId);
      }

      if (mediaIds.length > 0) {
        const medias = await this.mediaRepository.findMediaDetailsByIds(
          mediaIds,
          { tx, lock: true },
        );

        if (medias.find((m) => m.userUploadMedia.userId !== shop.ownerId)) {
          throw new CustomException({
            message: this.i18n.t('message.error.mediaNotOwned', { lang }),
            statusCode: HttpStatus.FORBIDDEN,
            errorCode: ErrorCode.FORBIDDEN,
          });
        }

        if (!this.mediaRepository.verifyMediaExistence(mediaIds, medias)) {
          throw new CustomException({
            message: this.i18n.t('message.error.mediaNotFound', { lang }),
            statusCode: HttpStatus.NOT_FOUND,
            errorCode: ErrorCode.NOT_FOUND,
          });
        }
      }

      const oldMediaIdsToDecrement: string[] = [];
      if (
        dto.logoId !== undefined &&
        shop.logoId &&
        dto.logoId !== shop.logoId
      ) {
        oldMediaIdsToDecrement.push(shop.logoId);
      }
      if (
        dto.bannerId !== undefined &&
        shop.bannerId &&
        dto.bannerId !== shop.bannerId
      ) {
        oldMediaIdsToDecrement.push(shop.bannerId);
      }
      for (const id of mediaIds) {
        await this.mediaRepository.incrementMediaUsage([id], tx);
      }
      for (const id of oldMediaIdsToDecrement) {
        await this.mediaRepository.decrementMediaUsage([id], tx);
      }

      const patch = {
        logoId: dto.logoId,
        bannerId: dto.bannerId,
        primaryColor: dto.primaryColor,
        secondaryColor: dto.secondaryColor,
        accentColor: dto.accentColor,
      };
      if (Object.values(patch).some((value) => value !== undefined)) {
        await this.shopRepository.update(shop.id, patch, tx);
      }

      const updatedShop = await this.shopRepository.getShopByOwnerBranding(
        shop.ownerId,
        tx,
      );
      return mapToLocalizedShopDetails(updatedShop!, lang);
    });
  }
}
