import { z } from 'zod';

const upsertTagTranslationSchema = z.object({
  locale: z.string().trim().min(2, 'Locale must be at least 2 chars').max(10), // e.g. 'en-US'
  name: z.string().trim().min(1, 'Name cannot be empty').max(255),
  description: z.string().optional(),
});

export const UpsertTagTranslationDtoSchema = upsertTagTranslationSchema;
export type UpsertTagTranslationDto = import('zod').output<
  typeof UpsertTagTranslationDtoSchema
>;
