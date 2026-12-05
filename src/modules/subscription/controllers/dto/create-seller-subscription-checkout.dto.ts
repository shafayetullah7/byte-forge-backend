import { z } from 'zod';

const createSellerSubscriptionCheckoutSchema = z.object({
  planId: z.uuid('Invalid plan ID format'),
});

export const CreateSellerSubscriptionCheckoutDtoSchema =
  createSellerSubscriptionCheckoutSchema;
export type CreateSellerSubscriptionCheckoutDto = import('zod').output<
  typeof CreateSellerSubscriptionCheckoutDtoSchema
>;
