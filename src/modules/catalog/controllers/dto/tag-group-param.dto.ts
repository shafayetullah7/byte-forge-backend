import { groupIdParamSchema } from './group-id-param.dto';

export const tagGroupParamSchema = groupIdParamSchema;
export const TagGroupParamDtoSchema = tagGroupParamSchema;
export type TagGroupParamDto = import('zod').output<
  typeof TagGroupParamDtoSchema
>;
