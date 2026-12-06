import { ContentMediaService } from '../services/content-media.service';
import { DrizzleService } from '@/_db/drizzle/drizzle.service';
import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { UpdateArticleDto } from '../../controllers/dto/update-article.dto';
import { assertEditableArticleStatus } from '../../domain/article-policy';
import { mapSellerArticle } from '../../mappers/seller-articles.mapper';
import { ArticleRepository } from '../../repositories/article.repository';

@Injectable()
export class UpdateArticleCommand {
  constructor(
    private readonly articleRepository: ArticleRepository,
    private readonly db: DrizzleService,
    private readonly contentMedia: ContentMediaService,
  ) {}

  async execute(shopId: string, articleId: string, dto: UpdateArticleDto) {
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
      if (!assertEditableArticleStatus(existing.moderationStatus)) {
        throw new BadRequestException(
          'Article cannot be edited in current status',
        );
      }

      if (dto.slug && dto.slug !== existing.slug) {
        const taken = await this.articleRepository.slugExists(
          shopId,
          dto.slug,
          articleId,
          tx,
        );
        if (taken) throw new ConflictException('Slug already exists');
      }

      await this.contentMedia.replace(
        shop.ownerId,
        existing.coverImageId,
        dto.coverImageId,
        tx,
      );
      const article = await this.articleRepository.updateArticle(
        shopId,
        articleId,
        {
          slug: dto.slug,
          coverImageId: dto.coverImageId,
          category: dto.category,
          readMinutes: dto.readMinutes,
        },
        dto.translations,
        tx,
      );

      if (!article) throw new NotFoundException('Article not found');
      return mapSellerArticle(article);
    });
  }
}
