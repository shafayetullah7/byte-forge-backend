import { z } from 'zod';

export const categoryTranslationParamSchema = z.object({
  category_id: z.string().uuid(),
  locale: z.string().min(2).max(10),
});

export const CategoryTranslationParamDtoSchema = categoryTranslationParamSchema;
export type CategoryTranslationParamDto = import('zod').output<
  typeof CategoryTranslationParamDtoSchema
>;
