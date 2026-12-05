import { z } from 'zod';

export const loginLocalAdminSchema = z.object({
  email: z
    .email({ message: 'Invalid email format' })
    .min(1, { message: 'Email is required' }),

  password: z.string().min(1, { message: 'Password is required' }),
});

export type LoginLocalAdminInput = z.output<typeof loginLocalAdminSchema>;

export const LoginLocalAdminDtoSchema = loginLocalAdminSchema;
export type LoginLocalAdminDto = import('zod').output<
  typeof LoginLocalAdminDtoSchema
>;
