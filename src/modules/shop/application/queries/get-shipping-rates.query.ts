import { Injectable } from '@nestjs/common';
import { LocationDirectoryQuery } from '@/modules/location/application/queries/location-directory.query';
import { ShopShippingRatesRepository } from '../../repositories/shop-shipping-rates.repository';
import { resolveTranslation } from '@/libs/utils/resolve-translation.util';

export type ShippingRateResponse = {
  districtId: string;
  districtName: string;
  divisionName: string;
  cost: string;
  costPerKg: string;
};

@Injectable()
export class GetShippingRatesQuery {
  constructor(
    private readonly locationDirectory: LocationDirectoryQuery,
    private readonly shopShippingRatesRepository: ShopShippingRatesRepository,
  ) {}

  async execute(
    shopId: string,
    lang: string = 'en',
  ): Promise<ShippingRateResponse[]> {
    const districts =
      await this.locationDirectory.listDistrictsWithDivisions();
    const rates = await this.shopShippingRatesRepository.findByShopId(shopId);

    const rateMap = new Map<string, { cost: string; costPerKg: string }>();
    for (const rate of rates) {
      rateMap.set(rate.districtId, {
        cost: rate.cost,
        costPerKg: rate.costPerKg,
      });
    }

    return districts.map((district) => {
      const districtTranslation = resolveTranslation(
        district.translations,
        lang,
      );
      const divisionTranslation = resolveTranslation(
        district.division.translations,
        lang,
      );
      const rate = rateMap.get(district.id);

      return {
        districtId: district.id,
        districtName: districtTranslation?.name ?? 'Unnamed District',
        divisionName: divisionTranslation?.name ?? 'Unnamed Division',
        cost: rate?.cost ?? '0',
        costPerKg: rate?.costPerKg ?? '0',
      };
    });
  }
}
