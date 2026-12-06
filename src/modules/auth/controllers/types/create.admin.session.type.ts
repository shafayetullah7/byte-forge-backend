import type { DeviceInfo } from '@/libs/types/device-info.type';
import { AdminAuth } from './admin-auth.type';

export type CreateAdminSession = {
  adminAuth: AdminAuth;
  deviceInfo: DeviceInfo;
  ip: string;
};
