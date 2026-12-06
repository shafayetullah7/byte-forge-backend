import type { DrizzleService } from '@/_db/drizzle/drizzle.service';
import { readUserEmail } from '../../repositories/user-email.read';

/** Narrow user-owned lookup for billing and other cross-domain callers. */
export function findUserEmail(db: DrizzleService, userId: string) {
  return readUserEmail(db, userId);
}
