import { z } from 'zod';
import { SlugSchema } from '@/libs/schemas/slug.schema';
import { articleTranslationsSchema } from './create-article.dto';

export const updateArticleSchema = z.object({
  slug: SlugSchema.optional(),
  coverImageId: z.string().uuid().optional().nullable(),
  category: z.string().trim().max(100).optional().nullable(),
  readMinutes: z.coerce.number().int().min(1).max(999).optional().nullable(),
  translations: articleTranslationsSchema.partial().optional(),
});

export const UpdateArticleDtoSchema = updateArticleSchema;
export type UpdateArticleDto = import('zod').output<
  typeof UpdateArticleDtoSchema
>;
