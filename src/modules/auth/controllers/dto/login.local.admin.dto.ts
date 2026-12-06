import { z } from 'zod';

export const loginLocalAdminSchema = z.object({
  email: z
    .email({ message: 'Invalid email format' })
    .min(1, { message: 'Email is required' })
    .max(255),

  password: z.string().min(1, { message: 'Password is required' }).max(255),
});

export type LoginLocalAdminInput = z.output<typeof loginLocalAdminSchema>;

export const LoginLocalAdminDtoSchema = loginLocalAdminSchema;
export type LoginLocalAdminDto = import('zod').output<
  typeof LoginLocalAdminDtoSchema
>;
