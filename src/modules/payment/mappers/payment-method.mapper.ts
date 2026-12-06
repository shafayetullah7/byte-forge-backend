import { PaymentMethodEnum } from '@/_db/drizzle/enum/payment-method.enum';

export interface PaymentMethodResponse {
  id: string;
  key: string;
  displayName: string;
  logoId: string | null;
  logoUrl: string | null;
  status: 'ACTIVE' | 'INACTIVE';
  description: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface PublicPaymentMethodResponse {
  id: string;
  key: string;
  displayName: string;
  logoId: string | null;
  logoUrl: string | null;
  description: string | null;
}

type PaymentMethodDetails = Omit<
  PaymentMethodResponse,
  'createdAt' | 'updatedAt'
> & { createdAt: Date; updatedAt: Date };

export function toPaymentMethodResponse(
  row: PaymentMethodDetails,
): PaymentMethodResponse {
  return {
    id: row.id,
    key: row.key,
    displayName: row.displayName,
    logoId: row.logoId ?? null,
    logoUrl: row.logoUrl ?? null,
    status: row.status,
    description: row.description ?? null,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export function toPublicPaymentMethodResponse<
  T extends PublicPaymentMethodResponse,
>(row: T): PublicPaymentMethodResponse {
  return {
    id: row.id,
    key: row.key,
    displayName: row.displayName,
    logoId: row.logoId ?? null,
    logoUrl: row.logoUrl ?? null,
    description: row.description ?? null,
  };
}

export const PAYMENT_METHOD_KEYS = Object.values(PaymentMethodEnum);
