import { DrizzleService } from '@/_db/drizzle/drizzle.service';
import { Injectable, NotFoundException } from '@nestjs/common';
import { ShopContentModerationStatusEnum } from '@/_db/drizzle/enum';
import { mapSellerArticle } from '../../mappers/seller-articles.mapper';
import { ArticleRepository } from '../../repositories/article.repository';

@Injectable()
export class ArchiveArticleCommand {
  constructor(
    private readonly articleRepository: ArticleRepository,
    private readonly db: DrizzleService,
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

      const updated = await this.articleRepository.updateSellerModerationStatus(
        shopId,
        articleId,
        ShopContentModerationStatusEnum.ARCHIVED,
        tx,
      );
      if (!updated) throw new NotFoundException('Article not found');

      const article = await this.articleRepository.findByIdForShop(
        shopId,
        articleId,
        tx,
      );
      if (!article) throw new NotFoundException('Article not found');
      return mapSellerArticle(article);
    });
  }
}
