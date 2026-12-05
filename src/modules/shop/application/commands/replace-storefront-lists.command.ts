import { Injectable } from '@nestjs/common';
import { DrizzleService } from '@/_db/drizzle/drizzle.service';
import type { ReplaceStorefrontListDto } from '../../controllers/dto/replace-storefront-list.dto';
import { ShopStorefrontRepository } from '../../repositories/shop-storefront.repository';
import { GetStorefrontQuery } from '../queries/get-storefront.query';

@Injectable()
export class ReplaceWhyChooseUsCommand {
  constructor(
    private readonly shopStorefrontRepository: ShopStorefrontRepository,
    private readonly getStorefrontQuery: GetStorefrontQuery,
    private readonly db: DrizzleService,
  ) {}

  async execute(shopId: string, dto: ReplaceStorefrontListDto, lang: string) {
    return this.db.transaction(async (tx) => {
      await this.shopStorefrontRepository.replaceWhyChooseUs(
        shopId,
        dto.items,
        tx,
      );
      return this.getStorefrontQuery.execute(shopId, lang, tx);
    });
  }
}

@Injectable()
export class ReplaceValuePointsCommand {
  constructor(
    private readonly shopStorefrontRepository: ShopStorefrontRepository,
    private readonly getStorefrontQuery: GetStorefrontQuery,
    private readonly db: DrizzleService,
  ) {}

  async execute(shopId: string, dto: ReplaceStorefrontListDto, lang: string) {
    return this.db.transaction(async (tx) => {
      await this.shopStorefrontRepository.replaceValuePoints(
        shopId,
        dto.items,
        tx,
      );
      return this.getStorefrontQuery.execute(shopId, lang, tx);
    });
  }
}
