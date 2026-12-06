import { DrizzleService } from '@/_db/drizzle/drizzle.service';
import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ShopContentModerationStatusEnum } from '@/_db/drizzle/enum';
import { RejectCampaignDto } from '../../controllers/dto/reject-campaign.dto';
import { CampaignRepository } from '../../repositories/campaign.repository';
import { GetAdminCampaignQuery } from '../queries/get-admin-campaign.query';

@Injectable()
export class RejectCampaignCommand {
  constructor(
    private readonly campaignRepository: CampaignRepository,
    private readonly getAdminCampaignQuery: GetAdminCampaignQuery,
    private readonly db: DrizzleService,
  ) {}

  async execute(campaignId: string, adminId: string, dto: RejectCampaignDto) {
    return this.db.transaction(async (tx) => {
      await this.campaignRepository.lockCampaign(campaignId, tx);
      const campaign = await this.campaignRepository.findByIdForAdmin(
        campaignId,
        tx,
      );
      if (!campaign) {
        throw new NotFoundException('Campaign not found');
      }
      if (
        campaign.moderationStatus !== ShopContentModerationStatusEnum.PENDING
      ) {
        throw new BadRequestException('Only pending campaigns can be rejected');
      }

      const updated = await this.campaignRepository.updateModerationStatus(
        campaignId,
        ShopContentModerationStatusEnum.REJECTED,
        {
          rejectedReason: dto.reason,
          moderatedByAdminId: adminId,
          moderatedAt: new Date(),
        },
        tx,
      );

      if (!updated) {
        throw new NotFoundException('Campaign not found');
      }

      return this.getAdminCampaignQuery.execute(campaignId, tx);
    });
  }
}
