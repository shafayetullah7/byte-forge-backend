import { eq } from 'drizzle-orm';
import { userTable } from '@/_db/drizzle/schema';
import type { DrizzleClient, DrizzleTx } from '@/libs/db/types';

export async function markEmailVerified(userId: string, tx: DrizzleTx) {
  await tx
    .update(userTable)
    .set({ emailVerifiedAt: new Date() })
    .where(eq(userTable.id, userId));
}

export async function updateUserEmail(
  executor: DrizzleClient | DrizzleTx,
  userId: string,
  email: string,
) {
  const [updated] = await executor
    .update(userTable)
    .set({ email })
    .where(eq(userTable.id, userId))
    .returning();

  return updated;
}
