import { z } from 'zod';
import { ProductStatusEnum } from '@/_db/drizzle/enum';
import { PaginationParamsSchema } from '@/libs/schemas/pagination.schema';

export const listPlantsQuerySchema = PaginationParamsSchema.extend({
  status: z.nativeEnum(ProductStatusEnum).optional(),
  categoryId: z.string().uuid().optional(),
  tagIds: z.string().uuid().array().max(10).optional(),
  sortBy: z
    .enum(['createdAt', 'updatedAt', 'name', 'price', 'inventory'])
    .default('createdAt'),
  sortOrder: z.enum(['asc', 'desc']).default('desc'),
});

export const ListPlantsQueryDtoSchema = listPlantsQuerySchema;
export type ListPlantsQueryDto = import('zod').output<
  typeof ListPlantsQueryDtoSchema
>;
