import { z } from 'zod';

export const groupIdParamSchema = z.object({
  groupId: z.uuid({ message: 'Invalid UUID format for Group ID parameter' }),
});

export const GroupIdParamDtoSchema = groupIdParamSchema;
export type GroupIdParamDto = import('zod').output<
  typeof GroupIdParamDtoSchema
>;
