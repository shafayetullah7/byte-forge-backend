import type { DrizzleService } from '@/_db/drizzle/drizzle.service';
import { shopExists } from '../../repositories/shop-existence.read';

/** Narrow shop-owned read usable without importing ShopModule. */
export function checkShopExists(db: DrizzleService, shopId: string) {
  return shopExists(db, shopId);
}
