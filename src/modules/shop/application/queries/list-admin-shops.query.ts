import { readAdminShopPage } from '../../repositories/admin-shop.read';
import { Injectable } from '@nestjs/common';
import { DrizzleService } from '@/_db/drizzle/drizzle.service';
import { paginate } from '@/libs/utils/pagination.util';
import type { AdminShopQueryDto } from '../../controllers/dto/admin-shop-query.dto';

@Injectable()
export class ListAdminShopsQuery {
  constructor(private readonly db: DrizzleService) {}

  async execute(query: AdminShopQueryDto) {
    const { limit = 20, page = 1 } = query;
    const offset = (page - 1) * limit;

    const { data, total } = await readAdminShopPage(
      this.db,
      query,
      limit,
      offset,
    );

    const transformedData = data.map((shop) => {
      const englishTranslation = shop.translations?.find(
        (t) => t.locale === 'en',
      );
      const addressEnglishTranslation =
        shop.shopAddressTable?.translations?.find((t) => t.locale === 'en');
      return {
        id: shop.id,
        ownerId: shop.ownerId,
        slug: shop.slug,
        status: shop.status,
        isVerified: shop.isVerified,
        nameEn: englishTranslation?.name || shop.slug,
        division: addressEnglishTranslation?.division || null,
        city: addressEnglishTranslation?.district || null,
        logoId: shop.logoId,
        logoUrl: shop.logo?.url || null,
        owner: shop.owner
          ? {
              firstName: shop.owner.firstName,
              lastName: shop.owner.lastName,
              userName: shop.owner.userName,
              avatar: shop.owner.avatar || null,
            }
          : null,
        verification: shop.shopVerificationTable
          ? {
              status: shop.shopVerificationTable.status,
              verifiedAt: shop.shopVerificationTable.verifiedAt || null,
              rejectionReason:
                shop.shopVerificationTable.rejectionReason || null,
            }
          : null,
        createdAt: shop.createdAt,
        updatedAt: shop.updatedAt,
      };
    });

    return paginate(transformedData, total, page, limit);
  }
}
