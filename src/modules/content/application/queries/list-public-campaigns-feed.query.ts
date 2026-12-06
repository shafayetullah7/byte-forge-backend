import { Injectable } from '@nestjs/common';
import { CheckSellerSubscriptionQuery } from '@/modules/subscription/application/queries/check-seller-subscription.query';
import type { ListCampaignsFeedQueryDto } from '../../controllers/dto/list-campaigns-feed-query.dto';
import {
  buildCampaignFeedEntitlementCondition,
  CampaignRepository,
} from '../../repositories/campaign.repository';

@Injectable()
export class ListPublicCampaignsFeedQuery {
  constructor(
    private readonly campaignRepository: CampaignRepository,
    private readonly checkSellerSubscription: CheckSellerSubscriptionQuery,
  ) {}

  execute(query: ListCampaignsFeedQueryDto, lang: string) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 24;
    const now = new Date();

    return this.campaignRepository.listPublicFeedPage(
      {
        page,
        limit,
        now,
        shopEntitlementCondition: buildCampaignFeedEntitlementCondition(
          this.checkSellerSubscription,
          now,
        ),
      },
      lang,
    );
  }
}
