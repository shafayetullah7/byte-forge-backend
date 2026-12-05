import type { AuthSession } from '@/modules/auth/contracts/admin-session.type';
import type { UserProfile } from '@/modules/user/contracts/user-profile.type';
import type { AuthorizedShop } from '@/modules/shop/contracts/authorized-shop.type';

export type TAuthorizedShop = AuthorizedShop;

export type AccessUserAuth = {
  user: UserProfile;
  session: AuthSession | null;
  shop?: TAuthorizedShop;
};
