import { z } from 'zod';

const adminSuspendShopSchema = z.object({
  reason: z
    .string()
    .min(10, 'Suspension reason must be at least 10 characters'),
});

export const AdminSuspendShopDtoSchema = adminSuspendShopSchema;
export type AdminSuspendShopDto = import('zod').output<
  typeof AdminSuspendShopDtoSchema
>;
