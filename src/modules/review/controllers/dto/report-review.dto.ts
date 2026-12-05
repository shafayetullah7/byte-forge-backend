import { z } from 'zod';

const reportReviewSchema = z.object({
  reason: z.string().trim().min(3).max(255),
  details: z.string().trim().max(2000).optional().nullable(),
});

export const ReportReviewDtoSchema = reportReviewSchema;
export type ReportReviewDto = import('zod').output<
  typeof ReportReviewDtoSchema
>;
