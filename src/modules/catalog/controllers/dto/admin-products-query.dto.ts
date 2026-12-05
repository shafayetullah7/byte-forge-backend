import { z } from 'zod';
import { PaginationParamsSchema } from '@/libs/schemas/pagination.schema';
import { ProductStatusEnum, ProductTypeEnum } from '@/_db/drizzle/enum';

export const AdminProductsQuerySchema = PaginationParamsSchema.extend({
  shopId: z.string().uuid().optional(),
  status: z.nativeEnum(ProductStatusEnum).optional(),
  productType: z.nativeEnum(ProductTypeEnum).optional().default('plant'),
  sortBy: z
    .enum(['createdAt', 'updatedAt', 'name', 'price'])
    .optional()
    .default('createdAt'),
  sortOrder: z.enum(['asc', 'desc']).optional().default('desc'),
});

export const AdminProductsQueryDtoSchema = AdminProductsQuerySchema;
export type AdminProductsQueryDto = import('zod').output<
  typeof AdminProductsQueryDtoSchema
>;

export const AdminProductIdParamSchema = z.object({
  productId: z.string().uuid(),
});

export const AdminProductIdParamDtoSchema = AdminProductIdParamSchema;
export type AdminProductIdParamDto = import('zod').output<
  typeof AdminProductIdParamDtoSchema
>;

export const ArchiveProductSchema = z.object({
  reason: z.string().trim().min(3).max(2000).optional(),
});

export const ArchiveProductDtoSchema = ArchiveProductSchema;
export type ArchiveProductDto = import('zod').output<
  typeof ArchiveProductDtoSchema
>;
