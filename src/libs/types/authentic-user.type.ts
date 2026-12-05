import type { AuthSession } from '@/modules/auth/contracts/admin-session.type';
import type { UserProfile } from '@/modules/user/contracts/user-profile.type';

export type TAuthenticUser = {
  user: UserProfile;
  /** Legacy user sessions removed (OIDC-only); always null for buyers. */
  session: AuthSession | null;
};
