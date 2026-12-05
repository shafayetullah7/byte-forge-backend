import { z } from 'zod';
import { SlugSchema } from '@/libs/schemas/slug.schema';

const updateTagGroupSchema = z.object({
  slug: SlugSchema.optional(),
  isActive: z.boolean().optional(),
});

export const UpdateTagGroupDtoSchema = updateTagGroupSchema;
export type UpdateTagGroupDto = import('zod').output<
  typeof UpdateTagGroupDtoSchema
>;
