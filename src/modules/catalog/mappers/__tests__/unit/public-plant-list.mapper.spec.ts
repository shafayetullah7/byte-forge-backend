import { mapPublicPlantList } from '../../public-plant-list.mapper';

type Row = Parameters<typeof mapPublicPlantList>[0][number];
type Detail = Parameters<typeof mapPublicPlantList>[1][number];

describe('public plant list mapping', () => {
  const createdAt = new Date('2026-01-01T00:00:00Z');
  const updatedAt = new Date('2026-01-02T00:00:00Z');
  const row = {
    productId: 'plant',
    slug: 'plant',
    name: null,
    availableQuantity: null,
    stockStatus: null,
    createdAt,
    updatedAt,
  } as Row;

  it('preserves missing-relation and translation fallbacks', () => {
    expect(mapPublicPlantList([row], [], 'bn')).toEqual([
      {
        id: 'plant',
        slug: 'plant',
        name: 'Untitled Plant',
        shortDescription: null,
        scientificName: null,
        commonNames: null,
        price: null,
        inventoryCount: 0,
        inStock: false,
        thumbnail: null,
        category: null,
        tags: [],
        careDifficulty: null,
        lightRequirement: null,
        wateringFrequency: null,
        humidityLevel: null,
        growthRate: null,
        shop: null,
        createdAt,
        updatedAt,
      },
    ]);
  });

  it('maps localized categories and tags, media and stock projections', () => {
    const detail = {
      productId: 'plant',
      category: {
        id: 'category',
        slug: 'category',
        translations: [{ locale: 'en', name: 'Category' }],
      },
      tags: [
        {
          tag: {
            id: 'tag',
            slug: 'tag',
            translations: [{ locale: 'bn', name: 'Localized tag' }],
          },
        },
      ],
    } as Detail;
    const populatedRow = {
      ...row,
      name: 'Plant',
      price: '100.00',
      availableQuantity: 4,
      stockStatus: 'LOW_STOCK',
      thumbnailId: 'thumbnail',
      thumbnailUrl: 'https://example.com/thumbnail',
      shopId: 'shop',
      shopSlug: null,
      shopName: null,
      shopLogoId: 'logo',
      shopLogoUrl: 'https://example.com/logo',
    } as Row;

    expect(mapPublicPlantList([populatedRow], [detail], 'bn')).toMatchObject([
      {
        name: 'Plant',
        price: '100.00',
        inventoryCount: 4,
        inStock: true,
        thumbnail: {
          id: 'thumbnail',
          url: 'https://example.com/thumbnail',
        },
        category: { id: 'category', slug: 'category', name: null },
        tags: [{ id: 'tag', slug: 'tag', name: 'Localized tag' }],
        shop: {
          id: 'shop',
          slug: '',
          name: 'Shop',
          logo: { id: 'logo', url: 'https://example.com/logo' },
        },
      },
    ]);
  });

  it('returns an empty list for an empty page', () => {
    expect(mapPublicPlantList([], [], 'en')).toEqual([]);
  });
});
