import { z } from 'zod';
import { PaginationParamsSchema } from '@/libs/schemas/pagination.schema';

export const PendingVerificationsQuerySchema = PaginationParamsSchema.pick({
  page: true,
  limit: true,
}).extend({
  limit: PaginationParamsSchema.shape.limit.default(20),
});

export type PendingVerificationsQuery = z.infer<
  typeof PendingVerificationsQuerySchema
>;
