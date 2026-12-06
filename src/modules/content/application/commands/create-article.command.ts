import { ContentMediaService } from '../services/content-media.service';
import { DrizzleService } from '@/_db/drizzle/drizzle.service';
import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ShopContentModerationStatusEnum } from '@/_db/drizzle/enum';
import { CreateArticleDto } from '../../controllers/dto/create-article.dto';
import { mapSellerArticle } from '../../mappers/seller-articles.mapper';
import { ArticleRepository } from '../../repositories/article.repository';

@Injectable()
export class CreateArticleCommand {
  constructor(
    private readonly articleRepository: ArticleRepository,
    private readonly db: DrizzleService,
    private readonly contentMedia: ContentMediaService,
  ) {}

  async execute(shopId: string, dto: CreateArticleDto) {
    return this.db.transaction(async (tx) => {
      const shop = await this.articleRepository.lockShop(shopId, tx);
      if (!shop) throw new NotFoundException('Shop not found');
      const slug =
        dto.slug ??
        (await this.articleRepository.generateUniqueSlug(
          shopId,
          dto.translations.en.title,
          tx,
        ));

      if (dto.slug) {
        const taken = await this.articleRepository.slugExists(
          shopId,
          dto.slug,
          undefined,
          tx,
        );
        if (taken) throw new ConflictException('Slug already exists');
      }

      const translations = {
        en: dto.translations.en,
        bn: dto.translations.bn ?? {
          title: dto.translations.en.title,
          excerpt: dto.translations.en.excerpt ?? null,
          body: dto.translations.en.body ?? null,
        },
      };

      await this.contentMedia.replace(shop.ownerId, null, dto.coverImageId, tx);
      const article = await this.articleRepository.createArticle(
        {
          shopId,
          slug,
          coverImageId: dto.coverImageId ?? null,
          category: dto.category ?? null,
          readMinutes: dto.readMinutes ?? null,
          moderationStatus: ShopContentModerationStatusEnum.DRAFT,
        },
        translations,
        tx,
      );

      if (!article) throw new NotFoundException('Article not found');
      return mapSellerArticle(article);
    });
  }
}
