import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { DrizzleService } from '@/_db/drizzle/drizzle.service';
import {
  ShopStatusEnum,
  ShopVerificationActionEnum,
  ShopVerificationStatusEnum,
} from '@/_db/drizzle/enum';
import { ShopVerificationRepository } from '../../repositories/shop-verification.repository';
import { ShopRepository } from '../../repositories/shop.repository';
import { ShopVerificationHistoryRepository } from '../../repositories/shop-verification-history.repository';
import { throwIfShopDomainError } from '../utils/shop-domain-error.util';

@Injectable()
export class ReactivateShopCommand {
  constructor(
    private readonly db: DrizzleService,
    private readonly shopRepository: ShopRepository,
    private readonly shopVerificationHistoryRepository: ShopVerificationHistoryRepository,
    private readonly shopVerificationRepository: ShopVerificationRepository,
  ) {}

  async execute(shopId: string) {
    await this.db.transaction(async (tx) => {
      const shop = await this.shopRepository.getShopEntityById(shopId, {
        tx,
        lock: true,
      });

      if (!shop) {
        throw new NotFoundException('Shop not found');
      }

      const previousStatus = shop.status;
      const verification = await this.shopVerificationRepository.findOne(
        { shopId },
        tx,
      );
      if (
        !verification?.verifiedAt ||
        (verification.status !== ShopVerificationStatusEnum.APPROVED &&
          !(
            previousStatus === ShopStatusEnum.SUSPENDED &&
            verification.status === ShopVerificationStatusEnum.REJECTED
          ))
      ) {
        throw new BadRequestException(
          'Shop must be verified before reactivation',
        );
      }

      try {
        shop.reactivate();
      } catch (error) {
        throwIfShopDomainError(error);
        throw error;
      }

      await this.shopRepository.updateShopEntity(shop, tx);
      if (verification.status !== ShopVerificationStatusEnum.APPROVED) {
        await this.shopVerificationRepository.update(
          { status: ShopVerificationStatusEnum.APPROVED },
          { shopId },
          tx,
        );
      }

      await this.shopVerificationHistoryRepository.create(
        {
          shopId,
          action: ShopVerificationActionEnum.REACTIVATED,
          previousStatus,
          newStatus: ShopStatusEnum.ACTIVE,
        },
        tx,
      );
    });

    return { message: 'Shop reactivated successfully' };
  }
}
