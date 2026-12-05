import { z } from 'zod';

export const RejectCampaignSchema = z.object({
  reason: z.string().trim().min(10, {
    message: 'Rejection reason must be at least 10 characters',
  }),
});

export const RejectCampaignDtoSchema = RejectCampaignSchema;
export type RejectCampaignDto = import('zod').output<
  typeof RejectCampaignDtoSchema
>;
