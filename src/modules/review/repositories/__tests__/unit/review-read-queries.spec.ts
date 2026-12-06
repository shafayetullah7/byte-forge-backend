import { ReviewStatusEnum } from '@/_db/drizzle/enum';
import { ReviewRepository } from '../../review.repository';

describe('ReviewRepository read-model delegation', () => {
  it('retains pagination and buyer relation loading', async () => {
    const data = [{ id: 'review' }];
    const findMany = jest.fn().mockResolvedValue(data);
    const where = jest.fn().mockResolvedValue([{ value: 11 }]);
    const from = jest.fn().mockReturnValue({ where });
    const select = jest.fn().mockReturnValue({ from });
    const repository = new ReviewRepository({
      client: { select, query: { reviewsTable: { findMany } } },
    } as never);

    await expect(
      repository.listBuyerReviews('buyer', { page: 2, limit: 5 }),
    ).resolves.toEqual({
      data,
      meta: { page: 2, limit: 5, total: 11, pages: 3 },
    });
    const options = (findMany.mock.calls as unknown[][])[0][0];
    expect(options).toMatchObject({
      limit: 5,
      offset: 5,
      with: { product: { with: { translations: true, thumbnail: true } } },
    });
    expect(select).toHaveBeenCalledTimes(1);
  });

  it('forces approved and visible filters for public product reviews', async () => {
    const repository = new ReviewRepository({} as never);
    const result = {
      data: [],
      meta: { page: 1, limit: 10, total: 0, pages: 0 },
    };
    const list = jest
      .spyOn(repository, 'listProductReviews')
      .mockResolvedValue(result);

    await expect(
      repository.listPublicProductReviews('product', { removedOnly: true }),
    ).resolves.toBe(result);
    expect(list).toHaveBeenCalledWith('product', {
      status: ReviewStatusEnum.APPROVED,
      removedOnly: false,
    });
  });

  it('preserves missing admin detail as null', async () => {
    const findFirst = jest.fn().mockResolvedValue(undefined);
    const repository = new ReviewRepository({
      client: { query: { reviewsTable: { findFirst } } },
    } as never);

    await expect(repository.getReviewById('missing')).resolves.toBeNull();
    const options = (findFirst.mock.calls as unknown[][])[0][0];
    expect(options).toMatchObject({
      with: {
        reports: {
          with: { reportedBySeller: true, resolvedByAdmin: true },
        },
      },
    });
  });
});
