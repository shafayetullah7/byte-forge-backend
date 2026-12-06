import { DrizzleService } from '@/_db/drizzle/drizzle.service';
import { Injectable, NotFoundException } from '@nestjs/common';
import { ShopContentModerationStatusEnum } from '@/_db/drizzle/enum';
import { mapSellerCampaign } from '../../mappers/seller-campaigns.mapper';
import { CampaignRepository } from '../../repositories/campaign.repository';

@Injectable()
export class ArchiveCampaignCommand {
  constructor(
    private readonly campaignRepository: CampaignRepository,
    private readonly db: DrizzleService,
  ) {}

  async execute(shopId: string, campaignId: string) {
    return this.db.transaction(async (tx) => {
      await this.campaignRepository.lockCampaign(campaignId, tx, shopId);
      const existing = await this.campaignRepository.findByIdForShop(
        shopId,
        campaignId,
        tx,
      );
      if (!existing) throw new NotFoundException('Campaign not found');

      await this.campaignRepository.updateModerationStatus(
        campaignId,
        ShopContentModerationStatusEnum.ARCHIVED,
        undefined,
        tx,
      );

      const campaign = await this.campaignRepository.findByIdForShop(
        shopId,
        campaignId,
        tx,
      );
      if (!campaign) throw new NotFoundException('Campaign not found');
      return mapSellerCampaign(campaign);
    });
  }
}
