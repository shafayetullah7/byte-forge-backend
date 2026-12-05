import { z } from 'zod';
import { PaginationParamsSchema } from '@/libs/schemas/pagination.schema';
import { OrderStatusEnum, PaymentStatusEnum } from '@/_db/drizzle/enum';

export const AdminOrdersQuerySchema = PaginationParamsSchema.extend({
  sortBy: z.enum(['createdAt', 'total']).optional().default('createdAt'),
  sortOrder: z.enum(['asc', 'desc']).optional().default('desc'),
  shopId: z.string().uuid().optional(),
  userId: z.string().uuid().optional(),
  status: z.nativeEnum(OrderStatusEnum).optional(),
  paymentStatus: z.nativeEnum(PaymentStatusEnum).optional(),
  search: z.string().optional(),
  dateFrom: z.string().date().optional(),
  dateTo: z.string().date().optional(),
});

export const AdminOrdersQueryDtoSchema = AdminOrdersQuerySchema;
export type AdminOrdersQueryDto = import('zod').output<
  typeof AdminOrdersQueryDtoSchema
>;

export const AdminOrderStatsQuerySchema = z.object({
  shopId: z.string().uuid().optional(),
  userId: z.string().uuid().optional(),
});

export const AdminOrderStatsQueryDtoSchema = AdminOrderStatsQuerySchema;
export type AdminOrderStatsQueryDto = import('zod').output<
  typeof AdminOrderStatsQueryDtoSchema
>;

export const AdminOrderIdParamSchema = z.object({
  orderId: z.string().uuid(),
});

export const AdminOrderIdParamDtoSchema = AdminOrderIdParamSchema;
export type AdminOrderIdParamDto = import('zod').output<
  typeof AdminOrderIdParamDtoSchema
>;
