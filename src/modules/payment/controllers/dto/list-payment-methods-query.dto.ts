import { z } from 'zod';

const listPaymentMethodsQuerySchema = z.object({
  search: z.string().trim().optional(),
  status: z.enum(['ACTIVE', 'INACTIVE']).optional(),
});

export const ListPaymentMethodsQueryDtoSchema = listPaymentMethodsQuerySchema;
export type ListPaymentMethodsQueryDto = import('zod').output<
  typeof ListPaymentMethodsQueryDtoSchema
>;
