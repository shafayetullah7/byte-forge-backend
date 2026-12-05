import { CustomException } from '@/libs/exceptions/custom.exception';
import { GetCartQuery } from '../../get-cart.query';
import { ValidateCartQuery } from '../../validate-cart.query';

describe('cart read ownership after guest migration', () => {
  it('rejects stale guest access before reading inventory', async () => {
    const service = {
      getCartWithItemsById: jest.fn().mockResolvedValue({
        id: 'cart',
        userId: 'user',
        guestToken: null,
        items: [],
      }),
      getInventoryByVariantIds: jest.fn(),
    };
    const getCart = new GetCartQuery(service as never);
    const validateCart = new ValidateCartQuery(service as never);
    const owner = { guestToken: 'old-guest' };

    await expect(getCart.execute('cart', 'en', owner)).rejects.toBeInstanceOf(
      CustomException,
    );
    await expect(
      validateCart.execute('cart', 'en', owner),
    ).rejects.toBeInstanceOf(CustomException);
    expect(service.getInventoryByVariantIds).not.toHaveBeenCalled();
  });
});
