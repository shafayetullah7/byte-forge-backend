import {
  mapCartItemToResult,
  mapVariantRowToCartItemResult,
} from '../../cart.mapper';

describe('cart item mapping', () => {
  const item = { id: 'item', variantId: 'variant', quantity: 2 };
  const variant = {
    price: '12.50',
    sku: 'SKU',
    translations: [{ locale: 'en', title: 'Small' }],
    plantAttributes: null,
    product: {
      slug: 'plant',
      productType: 'plant',
      shopId: 'shop',
      thumbnail: null,
      translations: [{ locale: 'en', name: 'Plant' }],
    },
  };

  it('uses the same response mapping for reads and mutations', () => {
    const mutation = mapVariantRowToCartItemResult(
      item,
      variant as never,
      null,
      'en',
    );
    const read = mapCartItemToResult({ ...item, variant } as never, 'en', null);

    expect(read).toEqual(mutation);
    expect(read).toMatchObject({
      lineTotal: '25.00',
      productName: 'Plant',
      variantTitle: 'Small',
      maxQuantity: 999,
    });
  });

  it('preserves the missing-variant fallback', () => {
    const read = mapCartItemToResult(
      { ...item, variant: null } as never,
      'en',
      null,
    );
    expect(read).toMatchObject({
      productName: 'Unknown Product',
      price: '0.00',
      lineTotal: '0.00',
      variantAttributes: null,
    });
  });
});
