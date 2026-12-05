import { plantAiDraftRequestSchema } from '../../application/plant-ai/plant-ai-draft.schema';

export const PlantAiDraftRequestDtoSchema = plantAiDraftRequestSchema;
export type PlantAiDraftRequestDto = import('zod').output<
  typeof PlantAiDraftRequestDtoSchema
>;
