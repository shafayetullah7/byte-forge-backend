import { z } from 'zod';

export const plantAiUsageStatsQuerySchema = z.object({
  usageDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'usageDate must be YYYY-MM-DD (UTC)')
    .optional(),
});

export const PlantAiUsageStatsQueryDtoSchema = plantAiUsageStatsQuerySchema;
export type PlantAiUsageStatsQueryDto = import('zod').output<
  typeof PlantAiUsageStatsQueryDtoSchema
>;
