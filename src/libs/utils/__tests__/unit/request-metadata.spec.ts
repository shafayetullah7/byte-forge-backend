import type { Request } from 'express';
import { DeviceType } from '@/_db/drizzle/enum/device.type.enum';
import { getClientIp } from '../../get-client-ip';
import { parseDeviceInfo } from '../../get-device-info';

describe('request metadata', () => {
  const request = (
    forwarded: string | string[] | undefined,
    remoteAddress?: string,
    ip?: string,
  ) =>
    ({
      headers: { 'x-forwarded-for': forwarded },
      socket: { remoteAddress },
      ip,
    }) as unknown as Request;

  it('ignores raw forwarded headers and uses the resolved Express address', () => {
    expect(getClientIp(request('203.0.113.4', '192.0.2.1'))).toBe('192.0.2.1');
    expect(getClientIp(request('203.0.113.4', '192.0.2.1', '2001:db8::1'))).toBe(
      '2001:db8::1',
    );
  });

  it('falls back to a valid socket address for malformed headers', () => {
    expect(getClientIp(request('invalid', '::1'))).toBe('127.0.0.1');
    expect(getClientIp(request(undefined, '192.0.2.1'))).toBe('192.0.2.1');
    expect(getClientIp(request('invalid', 'invalid'))).toBe('unknown');
  });

  it('handles a console user agent outside the persisted device enum', () => {
    const userAgent =
      'Mozilla/5.0 (PlayStation 4 3.11) AppleWebKit/537.73 (KHTML, like Gecko)';
    expect(parseDeviceInfo(userAgent).device.type).toBe(DeviceType.UNKNOWN);
  });

  it('preserves ordinary desktop fallback', () => {
    expect(parseDeviceInfo('').device.type).toBe(DeviceType.DESKTOP);
  });
});
