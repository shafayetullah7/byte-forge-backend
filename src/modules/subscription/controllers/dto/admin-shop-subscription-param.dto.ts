import { z } from 'zod';

const adminShopSubscriptionParamSchema = z.object({
  shopId: z.uuid('Invalid shop ID format'),
});

export const AdminShopSubscriptionParamDtoSchema =
  adminShopSubscriptionParamSchema;
export type AdminShopSubscriptionParamDto = import('zod').output<
  typeof AdminShopSubscriptionParamDtoSchema
>;
