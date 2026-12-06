import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ShopQueryService } from '@/modules/shop/application/queries/shop.query';
import { ReviewRepository } from '../../repositories/review.repository';

export type ReportSellerReviewParams = {
  reason: string;
  details?: string | null;
};

@Injectable()
export class ReportSellerReviewCommand {
  constructor(
    private readonly reviewRepository: ReviewRepository,
    private readonly shopQueryService: ShopQueryService,
  ) {}

  async execute(
    userId: string,
    reviewId: string,
    params: ReportSellerReviewParams,
  ) {
    const shop = await this.shopQueryService.getShopByOwnerId(userId);
    if (!shop) {
      throw new NotFoundException('Shop not found');
    }

    const reason = params.reason.trim();
    if (reason.length < 3 || reason.length > 255) {
      throw new BadRequestException('Invalid review report reason');
    }

    const report = await this.reviewRepository.createReviewReport({
      reviewId,
      reportedBySellerUserId: userId,
      reason,
      details: params.details,
    });
    if (!report) throw new NotFoundException('Review not found');
    return report;
  }
}
