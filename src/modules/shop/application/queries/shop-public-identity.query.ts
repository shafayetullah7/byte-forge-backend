import type { DrizzleService } from '@/_db/drizzle/drizzle.service';
import { findShopPublicIdentity } from '../../repositories/shop-public-identity.read';

/** Shop-owned public identity and branding read. */
export function getShopPublicIdentity(db: DrizzleService, shopId: string) {
  return findShopPublicIdentity(db, shopId);
}
