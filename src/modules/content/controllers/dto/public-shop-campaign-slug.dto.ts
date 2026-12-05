import { SlugSchema } from '@/libs/schemas/slug.schema';
import { publicShopSlugSchema } from './public-shop-slug.dto';

export const publicShopCampaignSlugSchema = publicShopSlugSchema.extend({
  campaignSlug: SlugSchema,
});

export const PublicShopCampaignSlugDtoSchema = publicShopCampaignSlugSchema;
export type PublicShopCampaignSlugDto = import('zod').output<
  typeof PublicShopCampaignSlugDtoSchema
>;
