import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ShopStatusEnum } from '@/_db/drizzle/enum';
import { DrizzleService } from '@/_db/drizzle/drizzle.service';
import { ShopFollowRepository } from '../../repositories/shop-follow.repository';
import { ShopRepository } from '../../repositories/shop.repository';

@Injectable()
export class FollowShopCommand {
  constructor(
    private readonly shopFollowRepository: ShopFollowRepository,
    private readonly shopRepository: ShopRepository,
    private readonly db: DrizzleService,
  ) {}

  async execute(userId: string, slug: string) {
    return this.db.transaction(async (tx) => {
      const shop = await this.shopRepository.findShopBySlug(slug, {
        tx,
        lock: true,
      });
      this.assertFollowableShop(shop, userId);
      const row = await this.shopFollowRepository.follow(shop.id, userId, tx);

      return {
        shopId: shop.id,
        slug: shop.slug,
        followedAt: row?.createdAt ?? null,
      };
    });
  }

  private assertFollowableShop(
    shop: Awaited<ReturnType<ShopRepository['findShopBySlug']>>,
    userId: string,
  ): asserts shop is NonNullable<typeof shop> {
    if (!shop || shop.status !== ShopStatusEnum.ACTIVE) {
      throw new NotFoundException('Shop not found');
    }

    if (!shop.isVerified) {
      throw new BadRequestException('Shop is not verified');
    }

    if (shop.ownerId === userId) {
      throw new BadRequestException('Cannot follow your own shop');
    }
  }
}
