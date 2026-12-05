import { z } from 'zod';
import { groupIdParamSchema } from './group-id-param.dto';
import { LOCALE_REGEX } from '@/libs/constants/regex.constants';

export const tagGroupTranslationParamSchema = groupIdParamSchema.extend({
  locale: z.string().regex(LOCALE_REGEX, { message: 'Invalid locale format' }),
});

export const TagGroupTranslationParamDtoSchema = tagGroupTranslationParamSchema;
export type TagGroupTranslationParamDto = import('zod').output<
  typeof TagGroupTranslationParamDtoSchema
>;
