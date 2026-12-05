import type {
  AdminProfile,
  AuthSession,
} from '@/modules/auth/contracts/admin-session.type';

export type AuthenticAdmin = {
  admin: AdminProfile;
  session: AuthSession;
};
