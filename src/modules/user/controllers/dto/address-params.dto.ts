import { z } from 'zod';

export const UUIDSchema = z.string().uuid({ message: 'Invalid UUID format' });

export const AddressIdParamsSchema = z.object({
  id: UUIDSchema,
});

export const AddressIdParamsDtoSchema = AddressIdParamsSchema;
export type AddressIdParamsDto = import('zod').output<
  typeof AddressIdParamsDtoSchema
>;
