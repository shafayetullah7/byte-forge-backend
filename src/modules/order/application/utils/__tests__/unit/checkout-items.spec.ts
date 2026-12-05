import {
  groupCheckoutItemsByShop,
  mapCheckoutItem,
  selectCheckoutItems,
} from '../../checkout-items';

describe('checkout item helpers', () => {
  it('preserves cart order and filters by selected IDs', () => {
    const items = [{ id: 'a' }, { id: 'b' }, { id: 'c' }];
    expect(selectCheckoutItems(items, ['c', 'a', 'a', 'missing'])).toEqual([
      items[0],
      items[2],
    ]);
  });

  it('groups items by shop in their existing order', () => {
    const a = { id: 'a', shopId: 'shop-1' };
    const b = { id: 'b', shopId: 'shop-2' };
    const c = { id: 'c', shopId: 'shop-1' };

    expect([...groupCheckoutItemsByShop([a, b, c])]).toEqual([
      ['shop-1', [a, c]],
      ['shop-2', [b]],
    ]);
  });

  it('preserves the missing variant fallback for checkout previews', () => {
    expect(
      mapCheckoutItem(
        {
          id: 'item',
          variantId: 'variant',
          quantity: 2,
          variant: null,
        } as never,
        'en',
      ),
    ).toMatchObject({
      id: 'item',
      variantId: 'variant',
      quantity: 2,
      price: '0.00',
      productName: 'Unknown Product',
      shopName: 'Unknown Shop',
    });
  });
});
