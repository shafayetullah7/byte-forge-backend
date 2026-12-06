import { eq } from 'drizzle-orm';
import type { DrizzleService } from '@/_db/drizzle/drizzle.service';
import { userTable } from '@/_db/drizzle/schema/user/user.schema';

export async function readUserEmail(db: DrizzleService, userId: string) {
  const [row] = await db.client
    .select({ email: userTable.email })
    .from(userTable)
    .where(eq(userTable.id, userId))
    .limit(1)
    .execute();

  return row?.email ?? null;
}
