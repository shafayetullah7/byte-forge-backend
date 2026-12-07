import { GetPublicShopCampaignQuery } from '../../get-public-shop-campaign.query';

describe('GetPublicShopCampaignQuery', () => {
  it('returns the base variant price as a number and excludes foreign products', async () => {
    const product = {
      id: 'plant',
      shopId: 'shop',
      slug: 'plant',
      status: 'ACTIVE',
      translations: [{ locale: 'en', name: 'Plant' }],
      thumbnail: null,
      variants: [
        { isBase: false, price: '25.00' },
        { isBase: true, price: '125.50' },
      ],
    };
    const campaign = {
      id: 'campaign',
      slug: 'winter-sale',
      type: 'DISCOUNT',
      startDate: new Date('2026-12-01T00:00:00Z'),
      endDate: new Date('2026-12-31T00:00:00Z'),
      discountPercent: 10,
      translations: [{ locale: 'en', title: 'Sale', description: null }],
      products: [
        { product },
        { product: { ...product, id: 'foreign', shopId: 'other' } },
        { product: { ...product, id: 'draft', status: 'DRAFT' } },
      ],
    };
    const query = new GetPublicShopCampaignQuery(
      {
        getShopBySlug: jest
          .fn()
          .mockResolvedValue({ id: 'shop', status: 'ACTIVE' }),
      } as never,
      {
        findApprovedByShopSlug: jest.fn().mockResolvedValue(campaign),
      } as never,
    );

    const result = await query.execute('shop', 'winter-sale', 'en');

    expect(result.slug).toBe('winter-sale');
    expect(result.products).toEqual([
      {
        id: 'plant',
        slug: 'plant',
        name: 'Plant',
        thumbnailUrl: '',
        price: 125.5,
      },
    ]);
  });
});
