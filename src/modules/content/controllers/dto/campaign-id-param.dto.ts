import { z } from 'zod';

export const campaignIdParamSchema = z.object({
  id: z.string().uuid('Invalid campaign ID format'),
});

export const CampaignIdParamDtoSchema = campaignIdParamSchema;
export type CampaignIdParamDto = import('zod').output<
  typeof CampaignIdParamDtoSchema
>;
