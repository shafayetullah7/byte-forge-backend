import { isIP } from 'node:net';
import type { Request } from 'express';

/** Resolve a syntactically valid IP, preserving the existing proxy precedence. */
export function getClientIp(req: Request): string {
  const forwarded = req.headers['x-forwarded-for'];
  const first = Array.isArray(forwarded) ? forwarded[0] : forwarded;
  const candidates = [first?.split(',')[0], req.socket?.remoteAddress];

  for (const candidate of candidates) {
    const ip = candidate?.trim();
    if (!ip || !isIP(ip)) continue;
    return ip === '::1' ? '127.0.0.1' : ip;
  }

  return 'unknown';
}
