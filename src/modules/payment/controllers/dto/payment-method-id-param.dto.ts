import { z } from 'zod';

const paymentMethodIdParamSchema = z.object({
  id: z.string().uuid(),
});

export const PaymentMethodIdParamDtoSchema = paymentMethodIdParamSchema;
export type PaymentMethodIdParamDto = import('zod').output<
  typeof PaymentMethodIdParamDtoSchema
>;
