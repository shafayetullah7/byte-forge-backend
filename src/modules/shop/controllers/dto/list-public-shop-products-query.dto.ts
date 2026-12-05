import { z } from 'zod';
import { PaginationParamsSchema } from '@/libs/schemas/pagination.schema';

export const listPublicShopProductsQuerySchema = PaginationParamsSchema.extend({
  sort: z
    .enum(['popular', 'price_asc', 'price_desc', 'newest', 'rating'])
    .optional()
    .default('popular'),
});

export const ListPublicShopProductsQueryDtoSchema =
  listPublicShopProductsQuerySchema;
export type ListPublicShopProductsQueryDto = import('zod').output<
  typeof ListPublicShopProductsQueryDtoSchema
>;
