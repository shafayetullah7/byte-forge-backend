import { Injectable, NestMiddleware } from '@nestjs/common';
import { Request, Response, NextFunction } from 'express';
import { randomUUID } from 'crypto';
import { CookieService } from '../modules/cookie/cookie.service';
import { isUuid } from '../utils/is-uuid.util';

const GUEST_TOKEN_COOKIE = 'guestToken';
const BF_XSRF_COOKIE = 'bf-xsrf-token';
const GUEST_TOKEN_MAX_AGE = 90 * 24 * 60 * 60 * 1000;

@Injectable()
export class GuestTokenMiddleware implements NestMiddleware {
  constructor(private readonly cookieService: CookieService) {}

  use(req: Request, res: Response, next: NextFunction) {
    const existing: unknown = req.cookies?.[GUEST_TOKEN_COOKIE];
    let token: string;
    if (typeof existing === 'string' && isUuid(existing)) {
      token = existing;
    } else {
      token = randomUUID();
      res.cookie(GUEST_TOKEN_COOKIE, token, {
        ...this.cookieService.getGuestTokenCookieOptions(),
        maxAge: GUEST_TOKEN_MAX_AGE,
      });
    }

    (req as Request & { guestToken: string }).guestToken = token;

    const xsrfToken: unknown = req.cookies?.[BF_XSRF_COOKIE];
    if (typeof xsrfToken !== 'string' || !isUuid(xsrfToken)) {
      this.cookieService.setBfXsrfToken(res, randomUUID());
    }

    next();
  }
}
