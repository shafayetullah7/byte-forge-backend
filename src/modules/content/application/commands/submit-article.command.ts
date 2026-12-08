import { DrizzleService } from '@/_db/drizzle/drizzle.service';
import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ShopContentModerationStatusEnum } from '@/_db/drizzle/enum';
import { assertEditableArticleStatus } from '../../domain/article-policy';
import { mapSellerArticle } from '../../mappers/seller-articles.mapper';
import { ArticleRepository } from '../../repositories/article.repository';

@Injectable()
export class SubmitArticleCommand {
  constructor(
    private readonly articleRepository: ArticleRepository,
    private readonly db: DrizzleService,
  ) {}

  async execute(shopId: string, articleId: string, shopStatus: string) {
    return this.db.transaction(async (tx) => {
      const shop = await this.articleRepository.lockShop(shopId, tx);
      if (!shop) throw new NotFoundException('Shop not found');
      if (shopStatus !== 'ACTIVE' || shop.status !== 'ACTIVE') {
        throw new BadRequestException('Shop must be active to submit articles');
      }

      await this.articleRepository.lockArticle(articleId, tx, shopId);
      const existing = await this.articleRepository.findByIdForShop(
        shopId,
        articleId,
        tx,
      );
      if (!existing) throw new NotFoundException('Article not found');

      if (!assertEditableArticleStatus(existing.moderationStatus)) {
        throw new BadRequestException('Article cannot be submitted');
      }

      const en = existing.translations.find((t) => t.locale === 'en');
      const bn = existing.translations.find((t) => t.locale === 'bn');
      if (
        !en?.title?.trim() ||
        !en?.excerpt?.trim() ||
        !en?.body?.trim() ||
        !bn?.title?.trim() ||
        !bn?.excerpt?.trim() ||
        !bn?.body?.trim()
      ) {
        throw new BadRequestException(
          'English and Bengali title, excerpt, and body are required to submit',
        );
      }

      const updated = await this.articleRepository.updateSellerModerationStatus(
        shopId,
        articleId,
        ShopContentModerationStatusEnum.PENDING,
        tx,
      );
      if (!updated) throw new NotFoundException('Article not found');

      const article = await this.articleRepository.findByIdForShop(
        shopId,
        updated.id,
        tx,
      );
      if (!article) throw new NotFoundException('Article not found');
      return mapSellerArticle(article);
    });
  }
}
