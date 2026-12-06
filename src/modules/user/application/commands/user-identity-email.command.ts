import type { DrizzleClient, DrizzleTx } from '@/libs/db/types';
import {
  markEmailVerified,
  updateUserEmail,
} from '../../repositories/user-email.persistence';

export function markIdentityEmailVerified(userId: string, tx: DrizzleTx) {
  return markEmailVerified(userId, tx);
}

export function synchronizeIdentityEmail(
  executor: DrizzleClient | DrizzleTx,
  userId: string,
  email: string,
) {
  return updateUserEmail(executor, userId, email);
}
