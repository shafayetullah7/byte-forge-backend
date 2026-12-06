import {
  mapCareInstructions,
  mapPlantDetails,
  mapPlantDetailsTranslation,
  mapProductTranslations,
  mapThumbnailMedia,
  mapVariantAttributes,
  mapVariantMedia,
  mapVariantTranslations,
} from '../../plant-write-payloads';

describe('shared plant write payloads', () => {
  it('preserves product translation order and optional values', () => {
    expect(
      mapProductTranslations('product', [
        { locale: 'en', name: 'Plant', shortDescription: '' },
        { locale: 'bn', name: 'Plant', description: 'Description' },
      ]),
    ).toStrictEqual([
      {
        productId: 'product',
        locale: 'en',
        name: 'Plant',
        description: undefined,
        shortDescription: null,
      },
      {
        productId: 'product',
        locale: 'bn',
        name: 'Plant',
        description: 'Description',
        shortDescription: null,
      },
    ]);
  });

  it('keeps English details separate from Bengali translations', () => {
    expect(
      mapPlantDetails({
        categoryId: 'category',
        lightRequirement: 'MEDIUM',
        wateringFrequency: 'WEEKLY',
        humidityLevel: 'MEDIUM',
        careDifficulty: 'EASY',
        translations: {
          en: { commonNames: 'English', origin: '' },
          bn: { commonNames: 'Bengali' },
        },
      }),
    ).toMatchObject({
      categoryId: 'category',
      commonNames: 'English',
      origin: null,
      scientificName: null,
      soilType: null,
    });
    expect(
      mapPlantDetailsTranslation('details', { commonNames: 'Bengali' }),
    ).toEqual({
      plantId: 'details',
      locale: 'bn',
      commonNames: 'Bengali',
      origin: null,
      soilType: null,
      toxicityInfo: null,
    });
  });

  it('normalizes missing and empty care instructions to null', () => {
    expect(
      mapCareInstructions({ lightInstructions: 'Bright', seasonalCare: '' }),
    ).toEqual({
      lightInstructions: 'Bright',
      wateringInstructions: null,
      humidityInstructions: null,
      fertilizerSchedule: null,
      repottingFrequency: null,
      pruningNotes: null,
      commonProblems: null,
      seasonalCare: null,
    });
  });

  it('preserves omitted attributes and explicit zero values', () => {
    expect(mapVariantAttributes('variant', undefined)).toStrictEqual({
      variantId: 'variant',
      growthStage: undefined,
      plantForm: undefined,
      variegation: undefined,
      leafDensity: undefined,
      stemCount: undefined,
      currentHeight: null,
      currentSpread: null,
      propagationType: undefined,
      containerType: undefined,
      containerSize: null,
      bundleType: null,
    });
    expect(
      mapVariantAttributes('variant', {
        growthStage: 'MATURE',
        plantForm: 'UPRIGHT',
        variegation: 'NONE',
        leafDensity: 'MEDIUM',
        stemCount: 0,
        propagationType: 'CUTTING',
        containerType: 'POT',
      }),
    ).toMatchObject({ stemCount: 0 });
  });

  it('trims titles and omits blank translations', () => {
    expect(
      mapVariantTranslations('variant', {
        en: { title: ' Small ' },
        bn: { title: '   ' },
      }),
    ).toEqual([{ variantId: 'variant', locale: 'en', title: 'Small' }]);
    expect(mapVariantTranslations('variant', { en: {}, bn: {} })).toEqual([]);
  });

  it('preserves thumbnail and ordered media associations', () => {
    expect(mapThumbnailMedia('product', 'thumbnail')).toEqual({
      productId: 'product',
      variantId: null,
      mediaId: 'thumbnail',
      displayOrder: -1,
      type: 'image',
    });
    expect(mapVariantMedia('product', 'variant', ['a', 'b'])).toEqual([
      {
        productId: 'product',
        variantId: 'variant',
        mediaId: 'a',
        displayOrder: 0,
        type: 'image',
      },
      {
        productId: 'product',
        variantId: 'variant',
        mediaId: 'b',
        displayOrder: 1,
        type: 'image',
      },
    ]);
    expect(mapVariantMedia('product', 'variant', undefined)).toEqual([]);
  });
});
