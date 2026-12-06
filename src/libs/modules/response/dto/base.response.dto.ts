import { z } from 'zod';
import { WarningSchema } from './response.warning.schema';

export const BaseResponseSchema = z
  .object({
    success: z.boolean(),
    message: z.string(),
    timestamp: z.string().datetime(),
    warnings: z.array(WarningSchema).optional(),
  })
  .strict();
