import { ShopStorefrontRepository } from '../../shop-storefront.repository';

describe('ShopStorefrontRepository list validation', () => {
  const item = {
    id: 'existing',
    translations: { en: { text: 'English' }, bn: { text: 'Bangla' } },
  };

  function setup() {
    const tx = {
      select: jest
        .fn()
        .mockReturnValueOnce({
          from: jest.fn().mockReturnValue({
            where: jest.fn().mockReturnValue({
              for: jest.fn().mockResolvedValue([{ id: 'shop' }]),
            }),
          }),
        })
        .mockReturnValueOnce({
          from: jest.fn().mockReturnValue({
            where: jest.fn().mockResolvedValue([{ id: 'existing' }]),
          }),
        }),
      delete: jest.fn(),
      insert: jest.fn(),
      update: jest.fn(),
    };
    const db = {
      transaction: (callback: (executor: typeof tx) => Promise<unknown>) =>
        callback(tx),
    };
    return {
      tx,
      repository: new ShopStorefrontRepository(db as never),
    };
  }

  it.each(['replaceWhyChooseUs', 'replaceValuePoints'] as const)(
    '%s rejects duplicate item IDs before writes',
    async (method) => {
      const { tx, repository } = setup();
      await expect(
        repository[method]('shop', [item, item]),
      ).rejects.toThrow('Duplicate storefront item ID');
      expect(tx.delete).not.toHaveBeenCalled();
      expect(tx.insert).not.toHaveBeenCalled();
      expect(tx.update).not.toHaveBeenCalled();
    },
  );

  it.each(['replaceWhyChooseUs', 'replaceValuePoints'] as const)(
    '%s rejects IDs outside the current shop list',
    async (method) => {
      const { tx, repository } = setup();
      await expect(
        repository[method]('shop', [{ ...item, id: 'foreign' }]),
      ).rejects.toThrow('Storefront item does not belong to shop');
      expect(tx.delete).not.toHaveBeenCalled();
      expect(tx.insert).not.toHaveBeenCalled();
    },
  );
});
