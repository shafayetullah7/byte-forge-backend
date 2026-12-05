import { z } from 'zod';

const updateReviewReportStatusSchema = z.object({
  status: z.enum(['OPEN', 'RESOLVED', 'DISMISSED']),
});

export const UpdateReviewReportStatusDtoSchema = updateReviewReportStatusSchema;
export type UpdateReviewReportStatusDto = import('zod').output<
  typeof UpdateReviewReportStatusDtoSchema
>;
