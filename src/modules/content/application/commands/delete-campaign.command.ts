import { DrizzleService } from '@/_db/drizzle/drizzle.service';
import { ContentMediaService } from '../services/content-media.service';
import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { assertDeletableCampaignStatus } from '../../domain/campaign-policy';
import { CampaignRepository } from '../../repositories/campaign.repository';

@Injectable()
export class DeleteCampaignCommand {
  constructor(
    private readonly campaignRepository: CampaignRepository,
    private readonly db: DrizzleService,
    private readonly contentMedia: ContentMediaService,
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
      if (!assertDeletableCampaignStatus(existing.moderationStatus)) {
        throw new BadRequestException('Approved campaigns cannot be deleted');
      }

      await this.contentMedia.replace(
        shop.ownerId,
        existing.bannerId,
        null,
        tx,
      );
      await this.campaignRepository.deleteCampaign(shopId, campaignId, tx);
      return { id: campaignId };
    });
  }
}
