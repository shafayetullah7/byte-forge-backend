import {
  readPublicShopMetrics,
  readShopMetrics,
} from '../../public-shop-metrics.read';

describe('public shop metric reads', () => {
  it('skips all metric queries for an empty shop page', async () => {
    const select = jest.fn();
    const db = { client: { select } } as never;

    await expect(readPublicShopMetrics(db, [])).resolves.toEqual({
      productCounts: [],
      orderCounts: [],
      reviewStats: [],
    });
    expect(select).not.toHaveBeenCalled();
  });

  it('normalizes absent single-shop aggregates to zero', async () => {
    const where = jest.fn().mockResolvedValue([]);
    const innerJoin = jest.fn().mockReturnValue({ where });
    const from = jest.fn().mockReturnValue({ where, innerJoin });
    const select = jest.fn().mockReturnValue({ from });
    const db = { client: { select } } as never;

    await expect(readShopMetrics(db, 'shop')).resolves.toEqual({
      totalProducts: 0,
      completedOrders: 0,
      averageRating: 0,
      reviewCount: 0,
    });
    expect(select).toHaveBeenCalledTimes(3);
  });
});
