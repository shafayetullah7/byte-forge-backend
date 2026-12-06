import type { NextFunction, Request, Response } from 'express';

export function createHttpSecurityMiddleware(production: boolean) {
  return (req: Request, res: Response, next: NextFunction): void => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Referrer-Policy', 'no-referrer');
    if (production) {
      res.setHeader('Strict-Transport-Security', 'max-age=31536000');
    }
    if (
      /^\/api\/v\d+\/(?:admin\/auth|user\/auth)(?:\/|$)/.test(req.path) ||
      req.headers.authorization ||
      req.cookies?.bfAccessToken ||
      req.cookies?.bfRefreshToken ||
      req.cookies?.adminAccessToken ||
      req.cookies?.adminRefreshToken
    ) {
      res.setHeader('Cache-Control', 'no-store');
    }
    next();
  };
}
