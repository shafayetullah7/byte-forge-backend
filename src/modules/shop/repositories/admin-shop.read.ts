import { and, asc, count, desc, eq, ilike, inArray, sql } from 'drizzle-orm';
import type { DrizzleService } from '@/_db/drizzle/drizzle.service';
import {
  shopTable,
  shopVerificationTable,
  shopVerificationHistoryTable,
} from '@/_db/drizzle/schema';
import { ShopVerificationStatusEnum } from '@/_db/drizzle/enum';
import type { AdminShopQueryDto } from '../controllers/dto/admin-shop-query.dto';

export async function readPendingVerifications(
  db: DrizzleService,
  limit: number,
  offset: number,
) {
  const whereClause = eq(
    shopVerificationTable.status,
    ShopVerificationStatusEnum.PENDING,
  );

  const [data, [{ total }]] = await Promise.all([
    db.client.query.shopVerificationTable.findMany({
      where: whereClause,
      with: {
        shop: {
          with: {
            translations: true,
          },
        },
      },
      limit,
      offset,
      orderBy: desc(shopVerificationTable.createdAt),
    }),
    db.client
      .select({ total: count() })
      .from(shopVerificationTable)
      .where(whereClause)
      .execute(),
  ]);
  return { data, total };
}

export async function readVerificationDetails(
  db: DrizzleService,
  shopId: string,
) {
  const [verification, history] = await Promise.all([
    db.client.query.shopVerificationTable.findFirst({
      where: eq(shopVerificationTable.shopId, shopId),
      with: {
        tradeLicenseMedia: {
          columns: {
            id: true,
            url: true,
            fileName: true,
          },
        },
        tinMedia: {
          columns: {
            id: true,
            url: true,
            fileName: true,
          },
        },
        utilityBillMedia: {
          columns: {
            id: true,
            url: true,
            fileName: true,
          },
        },
      },
    }),
    db.client.query.shopVerificationHistoryTable.findMany({
      where: eq(shopVerificationHistoryTable.shopId, shopId),
      orderBy: desc(shopVerificationHistoryTable.createdAt),
    }),
  ]);
  return { verification, history };
}

export async function readAdminShopDetail(db: DrizzleService, shopId: string) {
  const shop = await db.client.query.shopTable.findFirst({
    where: eq(shopTable.id, shopId),
    with: {
      owner: {
        columns: {
          id: true,
          firstName: true,
          lastName: true,
          userName: true,
          avatar: true,
          email: true,
          emailVerified: true,
          createdAt: true,
        },
      },
      logo: true,
      banner: true,
      translations: true,
      shopContactTable: true,
      shopAddressTable: {
        with: {
          translations: true,
        },
      },
      shopVerificationTable: {
        columns: {
          status: true,
        },
      },
    },
  });
  return shop;
}

export async function readAdminShopPage(
  db: DrizzleService,
  query: AdminShopQueryDto,
  limit: number,
  offset: number,
) {
  const { status, verificationStatus, search, sortBy, sortOrder } = query;
  const sortFn = sortOrder === 'asc' ? asc : desc;
  const sortByField =
    sortBy === 'updatedAt' ? shopTable.updatedAt : shopTable.createdAt;

  const baseConditions = [
    status ? eq(shopTable.status, status) : undefined,
    search ? ilike(shopTable.slug, `%${search}%`) : undefined,
  ];

  const verificationFilter = verificationStatus
    ? inArray(
        shopTable.id,
        db.client
          .select({ shopId: shopVerificationTable.shopId })
          .from(shopVerificationTable)
          .where(eq(shopVerificationTable.status, verificationStatus)),
      )
    : undefined;

  const where = and(...baseConditions, verificationFilter);

  const [data, [{ total }]] = await Promise.all([
    db.client.query.shopTable.findMany({
      where,
      orderBy: [sortFn(sortByField)],
      limit,
      offset,
      with: {
        owner: {
          columns: {
            id: true,
            firstName: true,
            lastName: true,
            userName: true,
            avatar: true,
          },
        },
        logo: true,
        translations: true,
        shopAddressTable: {
          with: {
            translations: true,
          },
        },
        shopVerificationTable: {
          columns: {
            id: true,
            shopId: true,
            status: true,
            verifiedAt: true,
            rejectionReason: true,
          },
        },
      },
    }),
    db.client
      .select({ total: sql`count(*)`.mapWith(Number) })
      .from(shopTable)
      .where(where)
      .execute(),
  ]);
  return { data, total };
}
