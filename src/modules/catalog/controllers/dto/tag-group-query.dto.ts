import { z } from 'zod';
import { PaginationParamsSchema } from '@/libs/schemas/pagination.schema';

const tagGroupQuerySchema = PaginationParamsSchema.extend({
  search: z.string().optional(),
  id: z.uuid().optional(),
  name: z.string().optional(),
  isActive: z.enum(['true', 'false']).optional(),
  sortBy: z.enum(['createdAt', 'updatedAt']).optional().default('createdAt'),
  sortOrder: z.enum(['asc', 'desc']).optional().default('desc'),
});

export const TagGroupQueryDtoSchema = tagGroupQuerySchema;
export type TagGroupQueryDto = import('zod').output<
  typeof TagGroupQueryDtoSchema
>;
