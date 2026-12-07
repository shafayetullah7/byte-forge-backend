import { mapPublicShopCampaign } from '../../public-shop-campaign.mapper';

describe('public shop campaign mapping', () => {
  it('preserves the canonical slug for list and detail navigation', () => {
    const result = mapPublicShopCampaign(
      {
        id: 'campaign-id',
        slug: 'winter-sale',
        type: 'DISCOUNT',
        startDate: new Date('2026-12-01T00:00:00Z'),
        endDate: new Date('2026-12-31T00:00:00Z'),
        discountPercent: 10,
        translations: [{ locale: 'en', title: 'Sale', description: null }],
      },
      'en',
    );

    expect(result.id).toBe('campaign-id');
    expect(result.slug).toBe('winter-sale');
    expect(result.title).toBe('Sale');
  });
});
