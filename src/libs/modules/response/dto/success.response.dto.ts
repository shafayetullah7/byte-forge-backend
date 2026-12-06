import { z } from 'zod';
import { BaseResponseSchema } from './base.response.dto';

export const SuccessResponseSchema = BaseResponseSchema.extend({
  success: z.literal(true),
  data: z.unknown(), // Will be refined per endpoint
});

export type SuccessResponse<T> = z.infer<typeof SuccessResponseSchema> & {
  data: T;
};
