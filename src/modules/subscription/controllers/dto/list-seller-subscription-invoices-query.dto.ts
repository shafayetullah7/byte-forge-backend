import { PaginationParamsSchema } from '@/libs/schemas/pagination.schema';

export const listSellerSubscriptionInvoicesQuerySchema = PaginationParamsSchema;

export const ListSellerSubscriptionInvoicesQueryDtoSchema =
  listSellerSubscriptionInvoicesQuerySchema;
export type ListSellerSubscriptionInvoicesQueryDto = import('zod').output<
  typeof ListSellerSubscriptionInvoicesQueryDtoSchema
>;
