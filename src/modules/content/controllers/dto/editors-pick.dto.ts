import { z } from 'zod';

export const EditorsPickSchema = z.object({
  isEditorsPick: z.boolean(),
});

export const EditorsPickDtoSchema = EditorsPickSchema;
export type EditorsPickDto = import('zod').output<typeof EditorsPickDtoSchema>;
