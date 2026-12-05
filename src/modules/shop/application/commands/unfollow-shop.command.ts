import { Injectable, NotFoundException } from '@nestjs/common';
import { DrizzleService } from '@/_db/drizzle/drizzle.service';
import { ShopFollowRepository } from '../../repositories/shop-follow.repository';
import { ShopRepository } from '../../repositories/shop.repository';

@Injectable()
export class UnfollowShopCommand {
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
      if (!shop) {
        throw new NotFoundException('Shop not found');
      }

      await this.shopFollowRepository.unfollow(shop.id, userId, tx);

      return { shopId: shop.id, slug: shop.slug };
    });
  }
}
