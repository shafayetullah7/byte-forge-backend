import { Injectable, Logger } from '@nestjs/common';
import { DrizzleService } from '@/_db/drizzle/drizzle.service';
import { paginate } from '@/libs/utils/pagination.util';
import { ListPublicPlantsQueryDto } from '../../controllers/dto/list-public-plants-query.dto';
import { CheckSellerSubscriptionQuery } from '@/modules/subscription/application/queries/check-seller-subscription.query';
import {
  mapPublicPlantList,
  type PublicPlantListItem,
} from '../../mappers/public-plant-list.mapper';
import {
  readPublicPlantDetails,
  readPublicPlantPage,
} from '../../repositories/public-plant-list.read';

export type { PublicPlantListItem } from '../../mappers/public-plant-list.mapper';

@Injectable()
export class ListPublicPlantsQuery {
  private readonly logger = new Logger(ListPublicPlantsQuery.name);

  constructor(
    private readonly db: DrizzleService,
    private readonly checkSellerSubscription: CheckSellerSubscriptionQuery,
  ) {}

  async execute(query: ListPublicPlantsQueryDto, lang: string = 'en') {
    try {
      const { page, limit } = query;
      const { total, rows } = await readPublicPlantPage(
        this.db,
        this.checkSellerSubscription,
        query,
        lang,
      );

      if (rows.length === 0) {
        return paginate<PublicPlantListItem>([], Number(total), page, limit);
      }

      const plantDetails = await readPublicPlantDetails(
        this.db,
        rows.map((row) => row.productId),
      );
      const result = mapPublicPlantList(rows, plantDetails, lang);
      return paginate(result, Number(total), page, limit);
    } catch (error) {
      this.logger.error(
        'Failed to list public plants',
        error instanceof Error ? error.stack : undefined,
      );
      throw error;
    }
  }
}
