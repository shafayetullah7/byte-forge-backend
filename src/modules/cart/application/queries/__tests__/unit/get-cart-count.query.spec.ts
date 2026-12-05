import { GetCartCountQuery } from '../../get-cart-count.query';

describe('GetCartCountQuery', () => {
  it('uses a single owner-scoped count operation', async () => {
    const getCountForOwner = jest
      .fn()
      .mockResolvedValue({ itemsCount: 2, totalQuantity: 5 });
    const query = new GetCartCountQuery({ getCountForOwner } as never);
    await expect(query.execute({ userId: 'buyer' })).resolves.toEqual({
      itemsCount: 2,
      totalQuantity: 5,
    });
    expect(getCountForOwner).toHaveBeenCalledWith({ userId: 'buyer' });
  });

  it('scopes guest counts to the guest token', async () => {
    const getCountForOwner = jest
      .fn()
      .mockResolvedValue({ itemsCount: 0, totalQuantity: 0 });
    const query = new GetCartCountQuery({ getCountForOwner } as never);
    await query.execute({ guestToken: 'guest' });
    expect(getCountForOwner).toHaveBeenCalledWith({ guestToken: 'guest' });
  });
});
