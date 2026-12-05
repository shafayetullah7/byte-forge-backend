import type {
  AdminProfile,
  AuthSession,
} from '@/modules/auth/contracts/admin-session.type';

export type AccessAdminAuth = {
  admin: AdminProfile;
  session?: AuthSession;
};
