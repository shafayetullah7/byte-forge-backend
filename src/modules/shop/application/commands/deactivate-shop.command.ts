import { Injectable, NotFoundException } from '@nestjs/common';
import { DrizzleService } from '@/_db/drizzle/drizzle.service';
import { ShopStatusEnum, ShopVerificationActionEnum } from '@/_db/drizzle/enum';
import type { AdminDeactivateShopDto } from '../../controllers/dto/admin-deactivate-shop.dto';
import { ShopRepository } from '../../repositories/shop.repository';
import { ShopVerificationHistoryRepository } from '../../repositories/shop-verification-history.repository';
import { throwIfShopDomainError } from '../utils/shop-domain-error.util';

@Injectable()
export class DeactivateShopCommand {
  constructor(
    private readonly db: DrizzleService,
    private readonly shopRepository: ShopRepository,
    private readonly shopVerificationHistoryRepository: ShopVerificationHistoryRepository,
  ) {}

  async execute(shopId: string, dto: AdminDeactivateShopDto) {
    await this.db.transaction(async (tx) => {
      const shop = await this.shopRepository.getShopEntityById(shopId, {
        tx,
        lock: true,
      });

      if (!shop) {
        throw new NotFoundException('Shop not found');
      }

      const previousStatus = shop.status;

      try {
        shop.deactivate();
      } catch (error) {
        throwIfShopDomainError(error);
        throw error;
      }

      await this.shopRepository.updateShopEntity(shop, tx);

      await this.shopVerificationHistoryRepository.create(
        {
          shopId,
          action: ShopVerificationActionEnum.DEACTIVATED,
          previousStatus,
          newStatus: ShopStatusEnum.INACTIVE,
          reason: dto.reason,
        },
        tx,
      );
    });

    return { message: 'Shop deactivated successfully' };
  }
}
