import { z } from 'zod';

const adminShopIdParamSchema = z.object({
  id: z.string().uuid('Invalid shop ID format'),
});

export const AdminShopIdParamDtoSchema = adminShopIdParamSchema;
export type AdminShopIdParamDto = import('zod').output<
  typeof AdminShopIdParamDtoSchema
>;
