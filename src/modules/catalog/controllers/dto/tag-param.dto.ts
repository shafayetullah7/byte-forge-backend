import { z } from 'zod';

export const tagParamSchema = z.object({
  tagId: z.uuid({ message: 'Must be a valid UUID format' }),
});

export const TagParamDtoSchema = tagParamSchema;
export type TagParamDto = import('zod').output<typeof TagParamDtoSchema>;
