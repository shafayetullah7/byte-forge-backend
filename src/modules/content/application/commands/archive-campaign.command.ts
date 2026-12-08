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
      const shop = await this.campaignRepository.lockShop(shopId, tx);
      if (!shop) throw new NotFoundException('Shop not found');
      await this.campaignRepository.lockCampaign(campaignId, tx, shopId);
      const existing = await this.campaignRepository.findByIdForShop(
        shopId,
        campaignId,
        tx,
      );
      if (!existing) throw new NotFoundException('Campaign not found');

      const updated =
        await this.campaignRepository.updateSellerModerationStatus(
          shopId,
          campaignId,
          ShopContentModerationStatusEnum.ARCHIVED,
          tx,
        );
      if (!updated) throw new NotFoundException('Campaign not found');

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
