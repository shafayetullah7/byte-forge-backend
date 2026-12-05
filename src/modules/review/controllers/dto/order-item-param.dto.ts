import { z } from 'zod';

const orderItemParamSchema = z.object({
  orderItemId: z.string().uuid(),
});

export const OrderItemParamDtoSchema = orderItemParamSchema;
export type OrderItemParamDto = import('zod').output<
  typeof OrderItemParamDtoSchema
>;
