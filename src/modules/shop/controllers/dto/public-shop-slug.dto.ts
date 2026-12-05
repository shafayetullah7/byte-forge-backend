import { shopSlugParamSchema } from './shop-slug-param.dto';

export const publicShopSlugSchema = shopSlugParamSchema;

export const PublicShopSlugDtoSchema = publicShopSlugSchema;
export type PublicShopSlugDto = import('zod').output<
  typeof PublicShopSlugDtoSchema
>;
