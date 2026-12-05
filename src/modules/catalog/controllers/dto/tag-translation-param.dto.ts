import { z } from 'zod';
import { tagParamSchema } from './tag-param.dto';
import { LOCALE_REGEX } from '@/libs/constants/regex.constants';

export const tagTranslationParamSchema = tagParamSchema.extend({
  locale: z.string().regex(LOCALE_REGEX, { message: 'Invalid locale format' }),
});

export const TagTranslationParamDtoSchema = tagTranslationParamSchema;
export type TagTranslationParamDto = import('zod').output<
  typeof TagTranslationParamDtoSchema
>;
