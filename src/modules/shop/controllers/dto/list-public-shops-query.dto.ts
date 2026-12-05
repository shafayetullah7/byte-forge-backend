import { z } from 'zod';
import { PaginationParamsSchema } from '@/libs/schemas/pagination.schema';

export const listPublicShopsQuerySchema = PaginationParamsSchema.extend({
  category: z.string().trim().optional(),
  sort: z
    .enum([
      'popular',
      'rating',
      'products',
      'followers',
      'engagement',
      'newest',
    ])
    .optional()
    .default('popular'),
}).transform((data) => ({
  ...data,
  sort:
    data.sort === 'followers' || data.sort === 'engagement'
      ? 'popular'
      : data.sort,
}));

export const ListPublicShopsQueryDtoSchema = listPublicShopsQuerySchema;
export type ListPublicShopsQueryDto = import('zod').output<
  typeof ListPublicShopsQueryDtoSchema
>;
