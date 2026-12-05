import { z } from 'zod';
import { PaginationParamsSchema } from '@/libs/schemas/pagination.schema';
import { ShopContentModerationStatusEnum } from '@/_db/drizzle/enum';

export const AdminArticlesQuerySchema = PaginationParamsSchema.extend({
  moderationStatus: z.nativeEnum(ShopContentModerationStatusEnum).optional(),
});

export const AdminArticlesQueryDtoSchema = AdminArticlesQuerySchema;
export type AdminArticlesQueryDto = import('zod').output<
  typeof AdminArticlesQueryDtoSchema
>;
