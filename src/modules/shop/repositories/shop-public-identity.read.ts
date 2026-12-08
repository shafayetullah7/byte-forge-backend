import { eq } from 'drizzle-orm';
import type { DrizzleService } from '@/_db/drizzle/drizzle.service';
import { shopTable } from '@/_db/drizzle/schema/shop';

export function findShopPublicIdentity(db: DrizzleService, shopId: string) {
  return db.client.query.shopTable.findFirst({
    where: eq(shopTable.id, shopId),
    with: {
      logo: {
        columns: { id: true, url: true },
      },
      translations: {
        columns: { locale: true, name: true },
      },
    },
  });
}
