import { emitShopNotification } from '../utils/emit-shop-notification';
import { HttpStatus, Injectable } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import {
  NotificationEventNames,
  ShopVerificationSubmittedEvent,
} from '@/libs/modules/events/events';
import { I18nService } from 'nestjs-i18n';
import { DrizzleService } from '@/_db/drizzle/drizzle.service';
import { ShopVerificationStatusEnum } from '@/_db/drizzle/enum';
import { MediaReferenceService } from '@/modules/media/application/media-reference.service';
import { CustomException } from '@/libs/exceptions/custom.exception';
import { ErrorCode } from '@/libs/modules/response/dto/error.schema';
import type { UpdateVerificationDto } from '../../controllers/dto/update-verification.dto';
import type { VerificationStatusResponse } from '../../mappers/verification.mapper';
import { mapShopRowToEntity } from '../../repositories/shop.repository.mapper';
import { ShopRepository } from '../../repositories/shop.repository';
import { ShopVerificationRepository } from '../../repositories/shop-verification.repository';
import { throwIfShopDomainError } from '../utils/shop-domain-error.util';
import { GetMyShopVerificationQuery } from '../queries/get-my-shop-verification.query';

@Injectable()
export class UpdateVerificationDocumentsCommand {
  constructor(
    private readonly db: DrizzleService,
    private readonly shopRepository: ShopRepository,
    private readonly shopVerificationRepository: ShopVerificationRepository,
    private readonly mediaReferences: MediaReferenceService,
    private readonly getMyShopVerificationQuery: GetMyShopVerificationQuery,
    private readonly i18n: I18nService,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  async execute(
    shopId: string,
    dto: UpdateVerificationDto,
    lang: string,
  ): Promise<VerificationStatusResponse | null> {
    const { ownerId, result } = await this.db.transaction(async (tx) => {
      const shopRow = await this.shopRepository.getShopById(shopId, {
        tx,
        lock: true,
      });

      if (!shopRow) {
        throw new CustomException({
          message: this.i18n.t('message.error.shopNotFound', { lang }),
          statusCode: HttpStatus.NOT_FOUND,
          errorCode: ErrorCode.NOT_FOUND,
        });
      }

      const verification = await this.shopVerificationRepository.findOne(
        { shopId },
        tx,
      );
      if (
        verification?.status === ShopVerificationStatusEnum.PENDING ||
        verification?.status === ShopVerificationStatusEnum.REVIEWING
      ) {
        throw new CustomException({
          message: this.i18n.t('message.error.verificationAlreadyPending', {
            lang,
          }),
          statusCode: HttpStatus.BAD_REQUEST,
          errorCode: ErrorCode.BAD_REQUEST,
        });
      }
      if (verification?.status === ShopVerificationStatusEnum.APPROVED) {
        throw new CustomException({
          message: this.i18n.t('message.error.shopAlreadyVerified', { lang }),
          statusCode: HttpStatus.BAD_REQUEST,
          errorCode: ErrorCode.BAD_REQUEST,
        });
      }

      const oldDocuments = [
        verification?.tradeLicenseDocumentId,
        verification?.tinDocumentId,
        verification?.utilityBillDocumentId,
      ];
      const nextDocuments = [
        dto.tradeLicenseDocumentId ?? oldDocuments[0],
        dto.tinDocumentId ?? oldDocuments[1],
        dto.utilityBillDocumentId ?? oldDocuments[2],
      ];
      const hasChanges =
        nextDocuments.some((id, index) => id !== oldDocuments[index]) ||
        (dto.tradeLicenseNumber !== undefined &&
          dto.tradeLicenseNumber !== verification?.tradeLicenseNumber) ||
        (dto.tinNumber !== undefined &&
          dto.tinNumber !== verification?.tinNumber);

      if (!hasChanges || !nextDocuments.some(Boolean)) {
        throw new CustomException({
          message: this.i18n.t('message.error.noChangesInResubmission', {
            lang,
          }),
          statusCode: HttpStatus.BAD_REQUEST,
          errorCode: ErrorCode.BAD_REQUEST,
        });
      }

      const oldIds = new Set(
        oldDocuments.filter((id): id is string => Boolean(id)),
      );
      const nextIds = new Set(
        nextDocuments.filter((id): id is string => Boolean(id)),
      );
      const added = [...nextIds].filter((id) => !oldIds.has(id));
      const removed = [...oldIds].filter((id) => !nextIds.has(id));

      if (added.length > 0) {
        const medias = await this.mediaReferences.findUserMediaReferences(
          added,
          {
            tx,
            lock: true,
          },
        );
        if (medias.some((m) => m.userId !== shopRow.ownerId)) {
          throw new CustomException({
            message: this.i18n.t('message.error.mediaNotOwned', { lang }),
            statusCode: HttpStatus.FORBIDDEN,
            errorCode: ErrorCode.FORBIDDEN,
          });
        }
        if (!this.mediaReferences.hasAllMediaReferences(added, medias)) {
          throw new CustomException({
            message: this.i18n.t('message.error.mediaNotFound', { lang }),
            statusCode: HttpStatus.NOT_FOUND,
            errorCode: ErrorCode.NOT_FOUND,
          });
        }
      }

      const shop = mapShopRowToEntity(shopRow);
      try {
        if (verification) {
          shop.resubmitVerificationDocuments(verification.status);
        } else {
          shop.submitForReview();
        }
      } catch (error) {
        throwIfShopDomainError(error);
        throw error;
      }

      await this.mediaReferences.incrementMediaUsage(added, tx);
      await this.mediaReferences.decrementMediaUsage(removed, tx);
      await this.shopRepository.updateShopEntity(shop, tx);

      const updatePayload: UpdateVerificationDto & {
        status: typeof ShopVerificationStatusEnum.PENDING;
        rejectionReason: null;
        adminNotes: null;
        verifiedAt: null;
      } = {
        status: ShopVerificationStatusEnum.PENDING,
        rejectionReason: null,
        adminNotes: null,
        verifiedAt: null,
      };

      if (dto.tradeLicenseNumber !== undefined) {
        updatePayload.tradeLicenseNumber = dto.tradeLicenseNumber;
      }
      if (dto.tradeLicenseDocumentId !== undefined) {
        updatePayload.tradeLicenseDocumentId = dto.tradeLicenseDocumentId;
      }
      if (dto.tinNumber !== undefined) {
        updatePayload.tinNumber = dto.tinNumber;
      }
      if (dto.tinDocumentId !== undefined) {
        updatePayload.tinDocumentId = dto.tinDocumentId;
      }
      if (dto.utilityBillDocumentId !== undefined) {
        updatePayload.utilityBillDocumentId = dto.utilityBillDocumentId;
      }

      if (verification) {
        await this.shopVerificationRepository.update(
          updatePayload,
          { shopId },
          tx,
        );
      } else {
        await this.shopVerificationRepository.create(
          { ...updatePayload, shopId },
          tx,
        );
      }

      return {
        ownerId: shopRow.ownerId,
        result: await this.getMyShopVerificationQuery.execute(
          shopRow.ownerId,
          tx,
        ),
      };
    });

    emitShopNotification(
      this.eventEmitter,
      NotificationEventNames.SHOP_VERIFICATION_SUBMITTED,
      new ShopVerificationSubmittedEvent({ shopId, ownerId }),
    );
    return result;
  }
}
