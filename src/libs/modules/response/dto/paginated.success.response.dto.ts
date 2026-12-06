import { z } from 'zod';
import { SuccessResponseSchema } from './success.response.dto';

export const PaginationMetaSchema = z.object({
  page: z.number().int().positive(),
  limit: z.number().int().positive(),
  total: z.number().int().nonnegative(),
  pages: z.number().int().nonnegative(),
});

export type ResponsePaginationMeta = z.infer<typeof PaginationMetaSchema>;

export const PaginatedSuccessResponseSchema = SuccessResponseSchema.extend({
  meta: PaginationMetaSchema,
});

export type PaginatedSuccessResponse<T> = z.infer<
  typeof PaginatedSuccessResponseSchema
> & { data: T };
