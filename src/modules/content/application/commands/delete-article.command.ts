import { ContentMediaService } from '../services/content-media.service';
import { DrizzleService } from '@/_db/drizzle/drizzle.service';
import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { assertDeletableArticleStatus } from '../../domain/article-policy';
import { ArticleRepository } from '../../repositories/article.repository';

@Injectable()
export class DeleteArticleCommand {
  constructor(
    private readonly articleRepository: ArticleRepository,
    private readonly db: DrizzleService,
    private readonly contentMedia: ContentMediaService,
  ) {}

  async execute(shopId: string, articleId: string) {
    return this.db.transaction(async (tx) => {
      const shop = await this.articleRepository.lockShop(shopId, tx);
      if (!shop) throw new NotFoundException('Shop not found');
      await this.articleRepository.lockArticle(articleId, tx, shopId);
      const existing = await this.articleRepository.findByIdForShop(
        shopId,
        articleId,
        tx,
      );
      if (!existing) throw new NotFoundException('Article not found');
      if (!assertDeletableArticleStatus(existing.moderationStatus)) {
        throw new BadRequestException('Approved articles cannot be deleted');
      }

      await this.contentMedia.replace(
        shop.ownerId,
        existing.coverImageId,
        null,
        tx,
      );
      await this.articleRepository.deleteArticle(shopId, articleId, tx);
      return { id: articleId };
    });
  }
}
