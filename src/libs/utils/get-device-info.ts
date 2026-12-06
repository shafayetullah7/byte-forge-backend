import {
  deviceInfoSchema,
  type DeviceInfo,
} from '@/libs/types/device-info.type';
import { UAParser } from 'ua-parser-js';
import { DeviceType } from '@/_db/drizzle/enum/device.type.enum';

export function parseDeviceInfo(userAgent: string): DeviceInfo {
  const parser = new UAParser(userAgent);
  const result = parser.getResult();
  const parsedType = result.device.type ?? DeviceType.DESKTOP;
  const deviceType =
    Object.values(DeviceType).find((type) => type === parsedType) ??
    DeviceType.UNKNOWN;

  const deviceInfo: DeviceInfo = {
    os: {
      name: result.os.name || 'unknown',
      version: result.os.version || 'unknown',
    },
    browser: {
      name: result.browser.name || 'unknown',
      version: result.browser.version || 'unknown',
    },
    device: {
      type: deviceType,
      brand: result.device.vendor || undefined,
      model: result.device.model || undefined,
    },
    isBot: /bot|crawl|spider|slurp/i.test(userAgent),
  };

  return deviceInfoSchema.parse(deviceInfo);
}
