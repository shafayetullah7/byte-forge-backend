import { NotFoundException } from '@nestjs/common';
import { eq } from 'drizzle-orm';
import type { DrizzleService } from '@/_db/drizzle/drizzle.service';
import { shopTable } from '@/_db/drizzle/schema';

export async function assertShopExists(
  db: DrizzleService,
  shopId: string,
): Promise<void> {
  const [shop] = await db.client
    .select({ id: shopTable.id })
    .from(shopTable)
    .where(eq(shopTable.id, shopId))
    .limit(1)
    .execute();

  if (!shop) {
    throw new NotFoundException('Shop not found');
  }
}
