import { assertShopExists } from '../../assert-shop-exists';

describe('assertShopExists', () => {
  it('preserves the existing lookup and missing-shop error', async () => {
    const execute = jest
      .fn()
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([{ id: 'shop' }]);
    const limit = jest.fn().mockReturnValue({ execute });
    const where = jest.fn().mockReturnValue({ limit });
    const from = jest.fn().mockReturnValue({ where });
    const db = { client: { select: jest.fn().mockReturnValue({ from }) } };
    await expect(assertShopExists(db as never, 'shop')).rejects.toMatchObject({
      message: 'Shop not found',
      status: 404,
    });
    await expect(
      assertShopExists(db as never, 'shop'),
    ).resolves.toBeUndefined();
    expect(limit).toHaveBeenCalledTimes(2);
    expect(limit).toHaveBeenCalledWith(1);
  });
});
