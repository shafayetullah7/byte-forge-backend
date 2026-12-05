import { z } from 'zod';

export const ResponseValidationErrorSchema = z.object({
  field: z.string(),
  message: z.string(),
  code: z.string().optional(),
});

export type ResponseValidationError = z.infer<
  typeof ResponseValidationErrorSchema
>;
