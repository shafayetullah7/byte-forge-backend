import { ReviewRepository } from '../../review.repository';

describe('ReviewRepository rating summary', () => {
  function setup(rows: { rating: number; count: number }[]) {
    const groupBy = jest.fn().mockResolvedValue(rows);
    const where = jest.fn().mockReturnValue({ groupBy });
    const from = jest.fn().mockReturnValue({ where });
    const select = jest.fn().mockReturnValue({ from });
    return {
      repository: new ReviewRepository({ client: { select } } as never),
      select,
    };
  }

  it('derives totals, average and distribution from one query', async () => {
    const { repository, select } = setup([
      { rating: 5, count: 3 },
      { rating: 1, count: 1 },
    ]);
    const result = await repository.getProductReviewSummary('product');
    expect(result.total).toBe(4);
    expect(result.average).toBe(4);
    expect(result.distribution.map((row) => row.percentage)).toEqual([
      75, 0, 0, 0, 25,
    ]);
    expect(select).toHaveBeenCalledTimes(1);
  });

  it('returns zero averages and percentages for an empty review set', async () => {
    const { repository } = setup([]);
    const result = await repository.getProductReviewSummary('product');
    expect(result.total).toBe(0);
    expect(result.average).toBe(0);
    expect(result.distribution.every((row) => row.percentage === 0)).toBe(true);
  });
});
