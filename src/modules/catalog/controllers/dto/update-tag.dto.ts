import { z } from 'zod';
import { SlugSchema } from '@/libs/schemas/slug.schema';

const updateTagSchema = z.object({
  groupId: z.uuid('Invalid UUID for group ID').optional(),
  slug: SlugSchema.optional(),
  isActive: z.boolean().optional(),
});

export const UpdateTagDtoSchema = updateTagSchema;
export type UpdateTagDto = import('zod').output<typeof UpdateTagDtoSchema>;
