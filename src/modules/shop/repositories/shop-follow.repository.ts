import { Injectable } from '@nestjs/common';
import { and, count, desc, eq } from 'drizzle-orm';
import { DrizzleService } from '@/_db/drizzle/drizzle.service';
import type { DrizzleTx } from '@/libs/db/types';
import { shopFollowsTable } from '@/_db/drizzle/schema/shop';

@Injectable()
export class ShopFollowRepository {
  constructor(private readonly db: DrizzleService) {}

  async follow(shopId: string, userId: string, tx?: DrizzleTx) {
    const [row] = await this.db
      .getExecutor(tx)
      .insert(shopFollowsTable)
      .values({ shopId, userId })
      .onConflictDoNothing({
        target: [shopFollowsTable.shopId, shopFollowsTable.userId],
      })
      .returning();
    if (row) return row;
    return this.db.getExecutor(tx).query.shopFollowsTable.findFirst({
      where: and(
        eq(shopFollowsTable.shopId, shopId),
        eq(shopFollowsTable.userId, userId),
      ),
    });
  }

  async unfollow(shopId: string, userId: string, tx?: DrizzleTx) {
    return this.db
      .getExecutor(tx)
      .delete(shopFollowsTable)
      .where(
        and(
          eq(shopFollowsTable.shopId, shopId),
          eq(shopFollowsTable.userId, userId),
        ),
      )
      .returning();
  }

  isFollowing(shopId: string, userId: string) {
    return this.db.client.query.shopFollowsTable.findFirst({
      where: and(
        eq(shopFollowsTable.shopId, shopId),
        eq(shopFollowsTable.userId, userId),
      ),
      columns: { id: true },
    });
  }

  async countByShopId(shopId: string) {
    const [row] = await this.db.client
      .select({ total: count() })
      .from(shopFollowsTable)
      .where(eq(shopFollowsTable.shopId, shopId));
    return row?.total ?? 0;
  }

  listFollowingByUserId(userId: string) {
    return this.db.client.query.shopFollowsTable.findMany({
      where: eq(shopFollowsTable.userId, userId),
      orderBy: desc(shopFollowsTable.createdAt),
      with: {
        shop: {
          with: { translations: true, logo: true, banner: true },
        },
      },
    });
  }
}
