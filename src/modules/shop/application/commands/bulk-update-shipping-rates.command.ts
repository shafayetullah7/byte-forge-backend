import { BadRequestException, Injectable } from '@nestjs/common';
import { DrizzleService } from '@/_db/drizzle/drizzle.service';
import { isShippingCost } from '../utils/shipping-rate-validation';
import { ShopShippingRatesRepository } from '../../repositories/shop-shipping-rates.repository';

export type BulkShippingRateItem = {
  districtId: string;
  cost: string;
  costPerKg?: string;
};

export type ShippingRate = {
  id: string;
  shopId: string;
  districtId: string;
  cost: string;
  costPerKg: string;
};

@Injectable()
export class BulkUpdateShippingRatesCommand {
  constructor(
    private readonly db: DrizzleService,
    private readonly shopShippingRatesRepository: ShopShippingRatesRepository,
  ) {}

  async execute(
    shopId: string,
    rates: BulkShippingRateItem[],
  ): Promise<ShippingRate[]> {
    if (
      new Set(rates.map((rate) => rate.districtId.toLowerCase())).size !==
      rates.length
    ) {
      throw new BadRequestException('Duplicate shipping district');
    }
    if (
      rates.some(
        (rate) =>
          !isShippingCost(rate.cost) || !isShippingCost(rate.costPerKg ?? '0'),
      )
    ) {
      throw new BadRequestException('Invalid shipping cost');
    }
    return this.db.transaction(async (tx) => {
      await this.shopShippingRatesRepository.assertDistrictsExist(
        rates.map((rate) => rate.districtId),
        tx,
      );
      const updated = await this.shopShippingRatesRepository.upsertBulk(
        shopId,
        rates,
        tx,
      );

      return updated.map((r) => ({
        id: r.id,
        shopId: r.shopId,
        districtId: r.districtId,
        cost: r.cost,
        costPerKg: r.costPerKg,
      }));
    });
  }
}
