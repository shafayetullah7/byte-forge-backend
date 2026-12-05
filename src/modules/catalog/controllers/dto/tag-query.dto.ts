import { z } from 'zod';
import { PaginationParamsSchema } from '@/libs/schemas/pagination.schema';

const tagQuerySchema = PaginationParamsSchema.extend({
  search: z.string().optional(),
  id: z.uuid().optional(),
  name: z.string().optional(),
  isActive: z.enum(['true', 'false']).optional(),
  groupId: z.uuid().optional(),
  sortBy: z.enum(['createdAt', 'updatedAt']).optional().default('createdAt'),
  sortOrder: z.enum(['asc', 'desc']).optional().default('desc'),
});

export const TagQueryDtoSchema = tagQuerySchema;
export type TagQueryDto = import('zod').output<typeof TagQueryDtoSchema>;
