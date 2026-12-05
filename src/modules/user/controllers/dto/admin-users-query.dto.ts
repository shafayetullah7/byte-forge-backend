import { z } from 'zod';
import { PaginationParamsSchema } from '@/libs/schemas/pagination.schema';

export const AdminUsersQuerySchema = PaginationParamsSchema.extend({
  sortBy: z.enum(['createdAt', 'name']).optional().default('createdAt'),
  sortOrder: z.enum(['asc', 'desc']).optional().default('desc'),
  buyersOnly: z
    .union([z.literal('true'), z.literal('false')])
    .optional()
    .transform((v) => v !== 'false'),
});

export const AdminUsersQueryDtoSchema = AdminUsersQuerySchema;
export type AdminUsersQueryDto = import('zod').output<
  typeof AdminUsersQueryDtoSchema
>;

export const AdminUserIdParamSchema = z.object({
  userId: z.string().uuid(),
});

export const AdminUserIdParamDtoSchema = AdminUserIdParamSchema;
export type AdminUserIdParamDto = import('zod').output<
  typeof AdminUserIdParamDtoSchema
>;
