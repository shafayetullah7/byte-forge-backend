import { Injectable } from '@nestjs/common';
import type { DrizzleTx } from '@/libs/db/types';
import { ProductRepository } from '../../repositories/product.repository';

export type CatalogProductSummary = {
  id: string;
  slug: string;
  name: string;
  thumbnailUrl: string | null;
  thumbnailId: string | null;
};

/**
 * Cross-module read facade for order, shop, and other callers.
 */
@Injectable()
export class CatalogQueryService {
  constructor(private readonly productRepository: ProductRepository) {}

  getProductSummaries(
    ids: string[],
    lang: string = 'en',
    tx?: DrizzleTx,
  ): Promise<CatalogProductSummary[]> {
    return tx
      ? this.productRepository.findSummariesByIds(ids, lang, tx)
      : this.productRepository.findSummariesByIds(ids, lang);
  }
}
