import { z } from 'zod';
import type {
  PaymentMethodResponse,
  PublicPaymentMethodResponse,
} from '../../mappers/payment-method.mapper';

export const PublicPaymentMethodSchema = z.object({
  id: z.string(),
  key: z.string(),
  displayName: z.string(),
  logoId: z.string().nullable(),
  logoUrl: z.string().nullable(),
  description: z.string().nullable(),
}) satisfies z.ZodType<PublicPaymentMethodResponse>;

export const PaymentMethodSchema = PublicPaymentMethodSchema.extend({
  status: z.enum(['ACTIVE', 'INACTIVE']),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
}) satisfies z.ZodType<PaymentMethodResponse>;
