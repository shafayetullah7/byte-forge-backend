import { createZodDto } from 'nestjs-zod';
import { groupIdParamSchema } from './group-id-param.dto';

export const tagGroupParamSchema = groupIdParamSchema;
export class TagGroupParamDto extends createZodDto(tagGroupParamSchema) {}
