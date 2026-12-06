import type { DrizzleTx } from '@/libs/db/types';
import { Injectable, NotFoundException } from '@nestjs/common';
import { mapAdminArticleDetail } from '../../mappers/admin-articles.mapper';
import { ArticleRepository } from '../../repositories/article.repository';

@Injectable()
export class GetAdminArticleQuery {
  constructor(private readonly articleRepository: ArticleRepository) {}

  async execute(articleId: string, tx?: DrizzleTx) {
    const article = await this.articleRepository.findByIdForAdmin(
      articleId,
      tx,
    );
    if (!article) {
      throw new NotFoundException('Article not found');
    }
    return mapAdminArticleDetail(article);
  }
}
