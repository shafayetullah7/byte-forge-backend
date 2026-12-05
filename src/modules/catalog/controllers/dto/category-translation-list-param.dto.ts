import { z } from 'zod';

const categoryTranslationListParamSchema = z.object({
  category_id: z.string().uuid({ message: 'Must be a valid UUID format' }),
});

export const CategoryTranslationListParamDtoSchema =
  categoryTranslationListParamSchema;
export type CategoryTranslationListParamDto = import('zod').output<
  typeof CategoryTranslationListParamDtoSchema
>;
