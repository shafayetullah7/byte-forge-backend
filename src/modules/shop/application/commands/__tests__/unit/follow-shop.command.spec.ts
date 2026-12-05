import { ShopStatusEnum } from '@/_db/drizzle/enum';
import { FollowShopCommand } from '../../follow-shop.command';

describe('FollowShopCommand', () => {
  function setup(status = ShopStatusEnum.ACTIVE, isVerified = true) {
    const tx = {};
    const shopRepository = {
      findShopBySlug: jest.fn().mockResolvedValue({
        id: 'shop',
        slug: 'shop-slug',
        ownerId: 'owner',
        status,
        isVerified,
      }),
    };
    const createdAt = new Date();
    const followRepository = {
      follow: jest.fn().mockResolvedValue({ createdAt }),
    };
    const db = {
      transaction: (callback: (value: typeof tx) => Promise<unknown>) =>
        callback(tx),
    };
    return {
      tx,
      shopRepository,
      followRepository,
      createdAt,
      command: new FollowShopCommand(
        followRepository as never,
        shopRepository as never,
        db as never,
      ),
    };
  }

  it('locks the shop and writes the follow in the same transaction', async () => {
    const { command, shopRepository, followRepository, tx, createdAt } =
      setup();
    await expect(command.execute('buyer', 'shop-slug')).resolves.toEqual({
      shopId: 'shop',
      slug: 'shop-slug',
      followedAt: createdAt,
    });
    expect(shopRepository.findShopBySlug).toHaveBeenCalledWith('shop-slug', {
      tx,
      lock: true,
    });
    expect(followRepository.follow).toHaveBeenCalledWith('shop', 'buyer', tx);
  });

  it('rejects following an unverified shop', async () => {
    const { command, followRepository } = setup(ShopStatusEnum.ACTIVE, false);
    await expect(command.execute('buyer', 'shop-slug')).rejects.toThrow(
      'Shop is not verified',
    );
    expect(followRepository.follow).not.toHaveBeenCalled();
  });

  it('rejects following your own shop', async () => {
    const { command, followRepository } = setup();
    await expect(command.execute('owner', 'shop-slug')).rejects.toThrow(
      'Cannot follow your own shop',
    );
    expect(followRepository.follow).not.toHaveBeenCalled();
  });
});
