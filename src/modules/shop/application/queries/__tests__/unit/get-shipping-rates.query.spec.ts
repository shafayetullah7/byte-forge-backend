import { GetShippingRatesQuery } from '../../get-shipping-rates.query';

describe('GetShippingRatesQuery', () => {
  it('preserves district order, locale fallback and missing rate defaults', async () => {
    const directory = {
      listDistrictsWithDivisions: jest.fn().mockResolvedValue([
        {
          id: 'a',
          translations: [{ locale: 'en', name: 'District A' }],
          division: { translations: [{ locale: 'bn', name: 'Division' }] },
        },
        {
          id: 'b',
          translations: [],
          division: { translations: [] },
        },
      ]),
    };
    const repository = {
      findByShopId: jest
        .fn()
        .mockResolvedValue([{ districtId: 'a', cost: '50', costPerKg: '10' }]),
    };
    const query = new GetShippingRatesQuery(
      directory as never,
      repository as never,
    );
    await expect(query.execute('shop', 'bn')).resolves.toEqual([
      {
        districtId: 'a',
        districtName: 'District A',
        divisionName: 'Division',
        cost: '50',
        costPerKg: '10',
      },
      {
        districtId: 'b',
        districtName: 'Unnamed District',
        divisionName: 'Unnamed Division',
        cost: '0',
        costPerKg: '0',
      },
    ]);
    expect(repository.findByShopId).toHaveBeenCalledWith('shop');
  });
});
