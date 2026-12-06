import { Injectable } from '@nestjs/common';
import { DrizzleService } from '@/_db/drizzle/drizzle.service';
import { CheckSellerSubscriptionQuery } from '@/modules/subscription/application/queries/check-seller-subscription.query';
import type { SearchSuggestQueryDto } from '../../controllers/dto/search-suggest-query.dto';
import { readSearchSuggestions } from '../../repositories/search-suggest.read';
import type { SearchSuggestCandidate } from './search-suggest.ranking';

export type SearchSuggestItem = SearchSuggestCandidate;

export type SearchSuggestResult = {
  items: SearchSuggestItem[];
};

@Injectable()
export class SearchSuggestQuery {
  constructor(
    private readonly db: DrizzleService,
    private readonly checkSellerSubscription: CheckSellerSubscriptionQuery,
  ) {}

  async execute(
    dto: SearchSuggestQueryDto,
    lang: string = 'en',
  ): Promise<SearchSuggestResult> {
    const rows = await readSearchSuggestions(
      this.db,
      this.checkSellerSubscription,
      dto.q,
      lang,
      new Date(),
      dto.limit ?? 20,
    );

    return {
      items: rows.map((row) => ({
        type: row.type,
        slug: row.slug,
        name: row.name,
        subtitle: row.subtitle ?? undefined,
        image:
          row.imageId && row.imageUrl
            ? { id: row.imageId, url: row.imageUrl }
            : null,
      })),
    };
  }
}
