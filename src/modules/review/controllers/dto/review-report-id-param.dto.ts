import { z } from 'zod';

const reviewReportIdParamSchema = z.object({
  reportId: z.string().uuid(),
});

export const ReviewReportIdParamDtoSchema = reviewReportIdParamSchema;
export type ReviewReportIdParamDto = import('zod').output<
  typeof ReviewReportIdParamDtoSchema
>;
