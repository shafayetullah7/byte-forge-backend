import { PaginationParamsSchema } from '@/libs/schemas/pagination.schema';

export const ListPublicShopReviewsQueryDtoSchema = PaginationParamsSchema;
export type ListPublicShopReviewsQueryDto = import('zod').output<
  typeof ListPublicShopReviewsQueryDtoSchema
>;
