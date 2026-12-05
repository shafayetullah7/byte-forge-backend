import { SlugSchema } from '@/libs/schemas/slug.schema';
import { publicShopSlugSchema } from './public-shop-slug.dto';

export const publicShopArticleSlugSchema = publicShopSlugSchema.extend({
  articleSlug: SlugSchema,
});

export const PublicShopArticleSlugDtoSchema = publicShopArticleSlugSchema;
export type PublicShopArticleSlugDto = import('zod').output<
  typeof PublicShopArticleSlugDtoSchema
>;
