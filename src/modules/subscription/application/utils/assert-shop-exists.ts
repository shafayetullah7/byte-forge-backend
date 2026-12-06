import { NotFoundException } from '@nestjs/common';
import type { DrizzleService } from '@/_db/drizzle/drizzle.service';
import { checkShopExists } from '@/modules/shop/application/queries/shop-existence.query';

export async function assertShopExists(
  db: DrizzleService,
  shopId: string,
): Promise<void> {
  if (!(await checkShopExists(db, shopId))) {
    throw new NotFoundException('Shop not found');
  }
}
