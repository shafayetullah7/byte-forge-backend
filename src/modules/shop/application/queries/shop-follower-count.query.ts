import { Injectable } from '@nestjs/common';
import { ShopFollowRepository } from '../../repositories/shop-follow.repository';

@Injectable()
export class ShopFollowerCountQuery {
  constructor(private readonly repository: ShopFollowRepository) {}

  execute(shopId: string): Promise<number> {
    return this.repository.countByShopId(shopId);
  }
}
