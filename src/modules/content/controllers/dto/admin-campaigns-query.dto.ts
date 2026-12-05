import { z } from 'zod';
import { PaginationParamsSchema } from '@/libs/schemas/pagination.schema';
import { ShopContentModerationStatusEnum } from '@/_db/drizzle/enum';

export const AdminCampaignsQuerySchema = PaginationParamsSchema.extend({
  moderationStatus: z.nativeEnum(ShopContentModerationStatusEnum).optional(),
});

export const AdminCampaignsQueryDtoSchema = AdminCampaignsQuerySchema;
export type AdminCampaignsQueryDto = import('zod').output<
  typeof AdminCampaignsQueryDtoSchema
>;
