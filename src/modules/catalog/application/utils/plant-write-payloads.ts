import type { CreatePlantDto } from '../../controllers/dto/create-plant.dto';
import type {
  TNewProductTranslation,
  TNewPlantDetails,
  TNewPlantDetailsTranslation,
  TNewPlantCareInstructions,
  TNewPlantVariantAttributes,
  TNewProductVariantTranslation,
  TNewProductMedia,
} from '@/_db/drizzle/schema';
import type {
  TLightRequirement,
  TWateringFrequency,
  THumidityLevel,
  TCareDifficulty,
  TGrowthRate,
} from '@/_db/drizzle/enum/plant-care.enum';

type VariantInput = CreatePlantDto['variants'][number];

export function mapProductTranslations(
  productId: string,
  translations: CreatePlantDto['translations'],
): TNewProductTranslation[] {
  return translations.map((translation) => ({
    productId,
    locale: translation.locale,
    name: translation.name,
    description: translation.description,
    shortDescription: translation.shortDescription || null,
  }));
}

export function mapPlantDetails(
  details: CreatePlantDto['plantDetails'],
): Omit<TNewPlantDetails, 'productId'> {
  return {
    categoryId: details.categoryId,
    scientificName: details.scientificName || null,
    commonNames: details.translations.en.commonNames || null,
    origin: details.translations.en.origin || null,
    lightRequirement: details.lightRequirement as TLightRequirement,
    wateringFrequency: details.wateringFrequency as TWateringFrequency,
    humidityLevel: details.humidityLevel as THumidityLevel,
    temperatureRange: details.temperatureRange || null,
    soilType: details.translations.en.soilType || null,
    careDifficulty: details.careDifficulty as TCareDifficulty,
    growthRate: details.growthRate as TGrowthRate,
    matureHeight: details.matureHeight || null,
    matureSpread: details.matureSpread || null,
    toxicityInfo: details.translations.en.toxicityInfo || null,
  };
}

export function mapPlantDetailsTranslation(
  plantId: string,
  details: CreatePlantDto['plantDetails']['translations']['bn'],
): TNewPlantDetailsTranslation {
  return {
    plantId,
    locale: 'bn',
    commonNames: details.commonNames || null,
    origin: details.origin || null,
    soilType: details.soilType || null,
    toxicityInfo: details.toxicityInfo || null,
  };
}

export function mapCareInstructions(
  instructions: NonNullable<CreatePlantDto['careGuide']>['en'],
): Omit<TNewPlantCareInstructions, 'productId'> {
  return {
    lightInstructions: instructions?.lightInstructions || null,
    wateringInstructions: instructions?.wateringInstructions || null,
    humidityInstructions: instructions?.humidityInstructions || null,
    fertilizerSchedule: instructions?.fertilizerSchedule || null,
    repottingFrequency: instructions?.repottingFrequency || null,
    pruningNotes: instructions?.pruningNotes || null,
    commonProblems: instructions?.commonProblems || null,
    seasonalCare: instructions?.seasonalCare || null,
  };
}

export function mapVariantAttributes(
  variantId: string,
  attrs: VariantInput['plantAttributes'],
): TNewPlantVariantAttributes {
  return {
    variantId,
    growthStage: attrs?.growthStage || undefined,
    plantForm: attrs?.plantForm || undefined,
    variegation: attrs?.variegation || undefined,
    leafDensity: attrs?.leafDensity || undefined,
    stemCount: attrs?.stemCount ?? undefined,
    currentHeight: attrs?.currentHeight || null,
    currentSpread: attrs?.currentSpread || null,
    propagationType: attrs?.propagationType || undefined,
    containerType: attrs?.containerType || undefined,
    containerSize: attrs?.containerSize || null,
    bundleType: attrs?.bundleType || null,
  };
}

export function mapVariantTranslations(
  variantId: string,
  translations: VariantInput['translations'],
): TNewProductVariantTranslation[] {
  const payloads: TNewProductVariantTranslation[] = [];
  const enTitle = translations.en.title?.trim();
  const bnTitle = translations.bn.title?.trim();
  if (enTitle) payloads.push({ variantId, locale: 'en', title: enTitle });
  if (bnTitle) payloads.push({ variantId, locale: 'bn', title: bnTitle });
  return payloads;
}

export function mapVariantMedia(
  productId: string,
  variantId: string,
  mediaIds: string[] | undefined,
): TNewProductMedia[] {
  return (mediaIds ?? []).map((mediaId, displayOrder) => ({
    productId,
    variantId,
    mediaId,
    displayOrder,
    type: 'image',
  }));
}

export function mapThumbnailMedia(
  productId: string,
  mediaId: string,
): TNewProductMedia {
  return {
    productId,
    variantId: null,
    mediaId,
    displayOrder: -1,
    type: 'image',
  };
}
