import { z } from 'zod';

const deleteMediaSchema = z.object({
  id: z.uuid(),
});

export const DeleteMediaDtoSchema = deleteMediaSchema;
export type DeleteMediaDto = import('zod').output<typeof DeleteMediaDtoSchema>;
