import { Type, type Schema } from '@google/genai';

const localeBlockSchema: Schema = {
  type: Type.OBJECT,
  required: ['name'],
  properties: {
    name: { type: Type.STRING },
    shortDescription: { type: Type.STRING },
    description: { type: Type.STRING },
  },
};

const plantDetailsLocaleSchema: Schema = {
  type: Type.OBJECT,
  properties: {
    commonNames: { type: Type.STRING },
    origin: { type: Type.STRING },
    soilType: { type: Type.STRING },
    toxicityInfo: { type: Type.STRING },
  },
};

const defaultVariantTitleLocaleSchema: Schema = {
  type: Type.OBJECT,
  required: ['title'],
  properties: {
    title: { type: Type.STRING },
  },
};

const careGuideLocaleSchema: Schema = {
  type: Type.OBJECT,
  properties: {
    lightInstructions: { type: Type.STRING },
    wateringInstructions: { type: Type.STRING },
    humidityInstructions: { type: Type.STRING },
    fertilizerSchedule: { type: Type.STRING },
    repottingFrequency: { type: Type.STRING },
    pruningNotes: { type: Type.STRING },
    commonProblems: { type: Type.STRING },
    seasonalCare: { type: Type.STRING },
  },
};

/** Gemini `responseSchema` for structured plant draft JSON. */
export function buildPlantAiDraftGeminiResponseSchema(): Schema {
  return {
    type: Type.OBJECT,
    required: ['translations', 'plantDetails', 'careGuide'],
    properties: {
      translations: {
        type: Type.OBJECT,
        required: ['en', 'bn'],
        properties: {
          en: localeBlockSchema,
          bn: localeBlockSchema,
        },
      },
      plantDetails: {
        type: Type.OBJECT,
        required: [
          'categoryId',
          'tagIds',
          'lightRequirement',
          'wateringFrequency',
          'humidityLevel',
          'careDifficulty',
          'translations',
        ],
        properties: {
          scientificName: { type: Type.STRING },
          categoryId: { type: Type.STRING },
          tagIds: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
          },
          lightRequirement: {
            type: Type.STRING,
            format: 'enum',
            enum: ['LOW', 'MEDIUM', 'BRIGHT_INDIRECT', 'DIRECT'],
          },
          wateringFrequency: {
            type: Type.STRING,
            format: 'enum',
            enum: ['DAILY', 'WEEKLY', 'BI_WEEKLY', 'MONTHLY'],
          },
          humidityLevel: {
            type: Type.STRING,
            format: 'enum',
            enum: ['LOW', 'MEDIUM', 'HIGH'],
          },
          careDifficulty: {
            type: Type.STRING,
            format: 'enum',
            enum: ['BEGINNER', 'INTERMEDIATE', 'EXPERT'],
          },
          growthRate: {
            type: Type.STRING,
            format: 'enum',
            enum: ['SLOW', 'MODERATE', 'FAST'],
          },
          temperatureRange: { type: Type.STRING },
          matureHeight: { type: Type.STRING },
          matureSpread: { type: Type.STRING },
          translations: {
            type: Type.OBJECT,
            required: ['en', 'bn'],
            properties: {
              en: plantDetailsLocaleSchema,
              bn: plantDetailsLocaleSchema,
            },
          },
        },
      },
      careGuide: {
        type: Type.OBJECT,
        required: ['en', 'bn'],
        properties: {
          en: careGuideLocaleSchema,
          bn: careGuideLocaleSchema,
        },
      },
      defaultVariant: {
        type: Type.OBJECT,
        required: ['growthStage', 'plantForm', 'translations'],
        properties: {
          growthStage: {
            type: Type.STRING,
            format: 'enum',
            enum: ['SEEDLING', 'JUVENILE', 'MATURE', 'CUTTING'],
          },
          plantForm: {
            type: Type.STRING,
            format: 'enum',
            enum: ['UPRIGHT', 'TRAILING', 'BUSHY', 'CLIMBING', 'ROSETTE'],
          },
          propagationType: {
            type: Type.STRING,
            format: 'enum',
            enum: [
              'CUTTING',
              'SEED',
              'TISSUE_CULTURE',
              'AIR_LAYER',
              'DIVISION',
            ],
          },
          containerType: {
            type: Type.STRING,
            format: 'enum',
            enum: [
              'NURSERY_POT',
              'DECORATIVE_POT',
              'HANGING_BASKET',
              'TERRARIUM',
              'GROW_BAG',
            ],
          },
          translations: {
            type: Type.OBJECT,
            required: ['en', 'bn'],
            properties: {
              en: defaultVariantTitleLocaleSchema,
              bn: defaultVariantTitleLocaleSchema,
            },
          },
        },
      },
    },
  };
}
