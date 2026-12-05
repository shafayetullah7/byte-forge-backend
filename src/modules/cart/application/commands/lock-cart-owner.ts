import { sql } from 'drizzle-orm';
import type { DrizzleTx } from '@/libs/db/types';

/** Lock the owner even before a cart row exists. Acquire user before guest. */
export async function lockCartOwner(
  tx: DrizzleTx,
  kind: 'user' | 'guest',
  identifier: string,
): Promise<void> {
  const key = kind === 'user' ? identifier.toLowerCase() : identifier;
  await tx.execute(
    sql`SELECT pg_advisory_xact_lock(419072, hashtext(${kind + ':' + key}))`,
  );
}
