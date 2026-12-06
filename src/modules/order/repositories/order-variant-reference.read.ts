import { eq, sql } from 'drizzle-orm';
import { orderItemsTable } from '@/_db/drizzle/schema/order';
import type { DrizzleTx } from '@/libs/db/types';

export async function hasOrderVariantReferences(
  variantId: string,
  tx: DrizzleTx,
): Promise<boolean> {
  const [orderRow] = await tx
    .select({ count: sql<number>`count(*)::int` })
    .from(orderItemsTable)
    .where(eq(orderItemsTable.variantId, variantId));

  return (orderRow?.count ?? 0) > 0;
}
