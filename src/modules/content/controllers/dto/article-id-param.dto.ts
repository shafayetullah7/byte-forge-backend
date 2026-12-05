import { z } from 'zod';

export const articleIdParamSchema = z.object({
  id: z.string().uuid('Invalid article ID format'),
});

export const ArticleIdParamDtoSchema = articleIdParamSchema;
export type ArticleIdParamDto = import('zod').output<
  typeof ArticleIdParamDtoSchema
>;
