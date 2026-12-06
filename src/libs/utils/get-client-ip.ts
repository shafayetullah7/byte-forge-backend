import { isIP } from 'node:net';
import type { Request } from 'express';

/** Express resolves forwarded addresses only through explicitly trusted proxies. */
export function getClientIp(req: Request): string {
  const candidates = [req.ip, req.socket?.remoteAddress];

  for (const candidate of candidates) {
    const ip = candidate?.trim();
    if (!ip || !isIP(ip)) continue;
    return ip === '::1' ? '127.0.0.1' : ip;
  }

  return 'unknown';
}
