import type { DeviceInfo } from '@/libs/types/device-info.type';

/** Authenticated admin profile; credentials are deliberately excluded. */
export type AdminProfile = {
  id: string;
  firstName: string;
  lastName: string;
  userName: string;
  avatar: string | null;
  createdAt: Date;
  updatedAt: Date;
};

/** Session context passed to guards and authentication services. */
export type AuthSession = {
  id: string;
  deviceInfo: DeviceInfo;
  ip: string | null;
  revoked: boolean;
  logoutAt: Date | null;
  expiresAt: Date;
  createdAt: Date;
  updatedAt: Date;
};
