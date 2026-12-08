import { DrizzleService } from '@/_db/drizzle/drizzle.service';
import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ShopContentModerationStatusEnum } from '@/_db/drizzle/enum';
import { isEditableContentStatus } from '../../domain/content-moderation-policy';
import { mapSellerCampaign } from '../../mappers/seller-campaigns.mapper';
import { CampaignRepository } from '../../repositories/campaign.repository';

@Injectable()
export class SubmitCampaignCommand {
  constructor(
    private readonly campaignRepository: CampaignRepository,
    private readonly db: DrizzleService,
  ) {}

  async execute(shopId: string, campaignId: string, shopStatus: string) {
    return this.db.transaction(async (tx) => {
      const shop = await this.campaignRepository.lockShop(shopId, tx);
      if (!shop) throw new NotFoundException('Shop not found');
      await this.campaignRepository.lockCampaign(campaignId, tx, shopId);
      if (shopStatus !== 'ACTIVE' || shop.status !== 'ACTIVE') {
        throw new BadRequestException(
          'Shop must be active to submit campaigns',
        );
      }

      const existing = await this.campaignRepository.findByIdForShop(
        shopId,
        campaignId,
        tx,
      );
      if (!existing) throw new NotFoundException('Campaign not found');

      if (!isEditableContentStatus(existing.moderationStatus)) {
        throw new BadRequestException('Campaign cannot be submitted');
      }

      const en = existing.translations.find((t) => t.locale === 'en');
      const bn = existing.translations.find((t) => t.locale === 'bn');
      if (!en?.title?.trim() || !bn?.title?.trim()) {
        throw new BadRequestException(
          'English and Bengali titles are required to submit',
        );
      }

      const updated =
        await this.campaignRepository.updateSellerModerationStatus(
          shopId,
          campaignId,
          ShopContentModerationStatusEnum.PENDING,
          tx,
        );
      if (!updated) throw new NotFoundException('Campaign not found');

      const campaign = await this.campaignRepository.findByIdForShop(
        shopId,
        updated.id,
        tx,
      );
      if (!campaign) throw new NotFoundException('Campaign not found');
      return mapSellerCampaign(campaign);
    });
  }
}
