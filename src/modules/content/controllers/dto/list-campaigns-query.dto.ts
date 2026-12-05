import { z } from 'zod';
import { PaginationParamsSchema } from '@/libs/schemas/pagination.schema';
import { ShopContentModerationStatusEnum } from '@/_db/drizzle/enum';

export const listCampaignsQuerySchema = PaginationParamsSchema.extend({
  moderationStatus: z.nativeEnum(ShopContentModerationStatusEnum).optional(),
});

export const ListCampaignsQueryDtoSchema = listCampaignsQuerySchema;
export type ListCampaignsQueryDto = import('zod').output<
  typeof ListCampaignsQueryDtoSchema
>;
