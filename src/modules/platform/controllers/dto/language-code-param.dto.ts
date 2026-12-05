import { z } from 'zod';

const languageCodeParamSchema = z.object({
  code: z.string().min(2).max(10),
});

export const LanguageCodeParamDtoSchema = languageCodeParamSchema;
export type LanguageCodeParamDto = import('zod').output<
  typeof LanguageCodeParamDtoSchema
>;
