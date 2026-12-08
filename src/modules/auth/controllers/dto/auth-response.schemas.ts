import { z } from 'zod';

const timestamp = z.iso.datetime();

export const AdminProfileSchema = z.object({
  id: z.string(),
  firstName: z.string(),
  lastName: z.string(),
  userName: z.string(),
  avatar: z.string().nullable(),
});

export const AdminAccountSchema = AdminProfileSchema.extend({
  createdAt: timestamp,
  updatedAt: timestamp,
});

export const AdminSessionResponseSchema = z.object({
  admin: AdminAccountSchema,
});

export const AdminOtpResponseSchema = z.object({
  expiresAt: timestamp,
});

export const OidcUserResponseSchema = z.object({
  id: z.string(),
  firstName: z.string(),
  lastName: z.string(),
  userName: z.string(),
  email: z.string(),
  emailVerified: z.boolean(),
  createdAt: timestamp,
  updatedAt: timestamp,
});
