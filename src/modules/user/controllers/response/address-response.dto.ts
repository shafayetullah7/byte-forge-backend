import { z } from 'zod';

// Response fields are populated by the application mapper, not by a DTO constructor.
export class AddressResponseDto {
  id!: string;
  type!: string;
  label!: string;
  recipientName!: string;
  phone!: string;
  addressLine1!: string;
  addressLine2!: string | null;
  districtId!: string;
  divisionId!: string;
  city!: string;
  state!: string | null;
  postalCode!: string | null;
  country!: string;
  companyName!: string | null;
  deliveryInstructions!: string | null;
  billingNotes!: string | null;
  isDefault!: boolean;
  createdAt!: string;
  updatedAt!: string;
}

export const AddressResponseSchema = z.object({
  id: z.string(),
  type: z.string(),
  label: z.string(),
  recipientName: z.string(),
  phone: z.string(),
  addressLine1: z.string(),
  addressLine2: z.string().nullable(),
  districtId: z.string(),
  divisionId: z.string(),
  city: z.string(),
  state: z.string().nullable(),
  postalCode: z.string().nullable(),
  country: z.string(),
  companyName: z.string().nullable(),
  deliveryInstructions: z.string().nullable(),
  billingNotes: z.string().nullable(),
  isDefault: z.boolean(),
  createdAt: z.string(),
  updatedAt: z.string(),
}) satisfies z.ZodType<AddressResponseDto>;
