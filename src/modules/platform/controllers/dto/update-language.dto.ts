import { z } from 'zod';

const updateLanguageSchema = z.object({
  name: z.string().trim().min(1, 'Name cannot be empty').max(100).optional(),
  isRtl: z.boolean().optional(),
  isActive: z.boolean().optional(),
});

export const UpdateLanguageDtoSchema = updateLanguageSchema;
export type UpdateLanguageDto = import('zod').output<
  typeof UpdateLanguageDtoSchema
>;
