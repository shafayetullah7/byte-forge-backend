import { z } from 'zod';
import { PaginationParamsSchema } from '@/libs/schemas/pagination.schema';

export const AddressTypeFilterSchema = z.object({
  type: z.enum(['shipping', 'billing', 'both']).optional(),
});

export const AddressTypeFilterDtoSchema = AddressTypeFilterSchema;
export type AddressTypeFilterDto = import('zod').output<
  typeof AddressTypeFilterDtoSchema
>;

export const AddressPaginationSchema = PaginationParamsSchema.extend({
  type: z.enum(['shipping', 'billing', 'both']).optional(),
});

export const AddressPaginationDtoSchema = AddressPaginationSchema;
export type AddressPaginationDto = import('zod').output<
  typeof AddressPaginationDtoSchema
>;
