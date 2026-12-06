import { Injectable } from '@nestjs/common';
import type { DrizzleTx } from '@/libs/db/types';
import { MediaReferenceService } from '@/modules/media/application/media-reference.service';
import {
  mapToVerificationStatusResponse,
  type VerificationStatusResponse,
  type VerificationMedia,
} from '../../mappers/verification.mapper';
import { ShopRepository } from '../../repositories/shop.repository';
import { ShopVerificationRepository } from '../../repositories/shop-verification.repository';

@Injectable()
export class GetMyShopVerificationQuery {
  constructor(
    private readonly shopRepository: ShopRepository,
    private readonly shopVerificationRepository: ShopVerificationRepository,
    private readonly mediaReferences: MediaReferenceService,
  ) {}

  async execute(
    userId: string,
    tx?: DrizzleTx,
  ): Promise<VerificationStatusResponse | null> {
    const shop = await this.shopRepository.getShopByOwnerId(
      userId,
      tx ? { tx } : undefined,
    );
    if (!shop) return null;

    const verification = await this.shopVerificationRepository.findOne(
      { shopId: shop.id },
      tx,
    );
    if (!verification) return null;

    const mediaIds = [
      verification.tradeLicenseDocumentId,
      verification.tinDocumentId,
      verification.utilityBillDocumentId,
    ].filter(Boolean) as string[];

    const mediaMap = new Map<string, VerificationMedia>();
    if (mediaIds.length > 0) {
      const medias = await this.mediaReferences.findUserMediaReferences(
        mediaIds,
        tx ? { tx, lock: false } : undefined,
      );
      medias.forEach((media) => mediaMap.set(media.id, media));
    }

    return mapToVerificationStatusResponse(verification, mediaMap);
  }
}
