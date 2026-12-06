import { DrizzleService } from '@/_db/drizzle/drizzle.service';
import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ShopContentModerationStatusEnum } from '@/_db/drizzle/enum';
import { RejectArticleDto } from '../../controllers/dto/reject-article.dto';
import { ArticleRepository } from '../../repositories/article.repository';
import { GetAdminArticleQuery } from '../queries/get-admin-article.query';

@Injectable()
export class RejectArticleCommand {
  constructor(
    private readonly articleRepository: ArticleRepository,
    private readonly getAdminArticleQuery: GetAdminArticleQuery,
    private readonly db: DrizzleService,
  ) {}

  async execute(articleId: string, adminId: string, dto: RejectArticleDto) {
    return this.db.transaction(async (tx) => {
      await this.articleRepository.lockArticle(articleId, tx);
      const article = await this.articleRepository.findByIdForAdmin(
        articleId,
        tx,
      );
      if (!article) {
        throw new NotFoundException('Article not found');
      }
      if (
        article.moderationStatus !== ShopContentModerationStatusEnum.PENDING
      ) {
        throw new BadRequestException('Only pending articles can be rejected');
      }

      const updated = await this.articleRepository.updateModerationStatus(
        articleId,
        ShopContentModerationStatusEnum.REJECTED,
        {
          rejectedReason: dto.reason,
          moderatedByAdminId: adminId,
          moderatedAt: new Date(),
        },
        tx,
      );

      if (!updated) {
        throw new NotFoundException('Article not found');
      }

      return this.getAdminArticleQuery.execute(articleId, tx);
    });
  }
}
