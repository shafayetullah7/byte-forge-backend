import { ProductStatusEnum, ShopStatusEnum } from '@/_db/drizzle/enum';
import { mapWishlistItem } from '../../wishlist.mapper';

describe('wishlist visibility', () => {
  it('retains the removable saved item but hides unpublished product data', () => {
    const item = {
      id: 'saved',
      variantId: 'variant',
      createdAt: new Date(),
      variant: {
        id: 'variant',
        isActive: true,
        sku: 'private',
        price: '50',
        product: {
          status: ProductStatusEnum.DRAFT,
          shop: { status: ShopStatusEnum.ACTIVE },
        },
      },
    };
    expect(mapWishlistItem(item as never, 'en')).toEqual({
      id: item.id,
      variantId: item.variantId,
      addedAt: item.createdAt,
      variant: null,
      product: null,
      shop: null,
    });
  });
});
