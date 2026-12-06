import { DrizzleService } from '@/_db/drizzle/drizzle.service';
import { ContentMediaService } from '../services/content-media.service';
import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { UpdateCampaignDto } from '../../controllers/dto/update-campaign.dto';
import { assertEditableCampaignStatus } from '../../domain/campaign-policy';
import { mapSellerCampaign } from '../../mappers/seller-campaigns.mapper';
import { CampaignRepository } from '../../repositories/campaign.repository';

@Injectable()
export class UpdateCampaignCommand {
  constructor(
    private readonly campaignRepository: CampaignRepository,
    private readonly db: DrizzleService,
    private readonly contentMedia: ContentMediaService,
  ) {}

  async execute(shopId: string, campaignId: string, dto: UpdateCampaignDto) {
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
      if (!assertEditableCampaignStatus(existing.moderationStatus)) {
        throw new BadRequestException(
          'Campaign cannot be edited in current status',
        );
      }

      if (dto.productIds) {
        const valid = await this.campaignRepository.validateProductIdsForShop(
          shopId,
          dto.productIds,
          tx,
        );
        if (!valid) {
          throw new BadRequestException(
            'One or more products are invalid or not active',
          );
        }
      }

      if (dto.slug && dto.slug !== existing.slug) {
        const taken = await this.campaignRepository.slugExists(
          shopId,
          dto.slug,
          campaignId,
          tx,
        );
        if (taken) throw new ConflictException('Slug already exists');
      }

      const startDate = dto.startDate
        ? new Date(dto.startDate)
        : existing.startDate;
      const endDate = dto.endDate ? new Date(dto.endDate) : existing.endDate;
      if (endDate <= startDate) {
        throw new BadRequestException('End date must be after start date');
      }

      await this.contentMedia.replace(
        shop.ownerId,
        existing.bannerId,
        dto.bannerId,
        tx,
      );
      const campaign = await this.campaignRepository.updateCampaign(
        shopId,
        campaignId,
        {
          slug: dto.slug,
          type: dto.type,
          bannerId: dto.bannerId,
          discountPercent: dto.discountPercent,
          startDate: dto.startDate ? new Date(dto.startDate) : undefined,
          endDate: dto.endDate ? new Date(dto.endDate) : undefined,
        },
        dto.translations,
        dto.productIds,
        tx,
      );

      if (!campaign) throw new NotFoundException('Campaign not found');
      return mapSellerCampaign(campaign);
    });
  }
}
