import {
  CanActivate,
  ExecutionContext,
  Injectable,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { Request, Response } from 'express';
import { AdminSessionService } from '@/modules/auth/application/admin-session.service';
import { AdminAuthService } from '@/modules/auth/application/admin-auth.service';
import { AccessAdminAuth } from '@/libs/types';
import { CookieService } from '@/libs/modules/cookie/cookie.service';
import { AppConfigService } from '@/libs/modules/app-config/app-config.service';
import { assertAdminCsrfToken } from '@/libs/security/csrf';

type RequestWithUser = Request & { user?: AccessAdminAuth };

@Injectable()
export class AdminAuthGuard implements CanActivate {
  constructor(
    private readonly adminSessionService: AdminSessionService,
    private readonly adminAuthService: AdminAuthService,
    private readonly cookieService: CookieService,
    private readonly configService: AppConfigService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<RequestWithUser>();
    const response = context.switchToHttp().getResponse<Response>();

    assertAdminCsrfToken(request, this.configService.allowedOrigins);

    // 2. JWT Verification
    const accessToken = request.cookies?.adminAccessToken as string | undefined;
    const refreshToken = request.cookies?.adminRefreshToken as
      string | undefined;

    let payload: Awaited<ReturnType<AdminAuthService['verifyAccessToken']>>;
    let refreshedAccessToken: string | undefined;

    try {
      if (!accessToken) {
        throw new Error('No access token');
      }
      payload = await this.adminAuthService.verifyAccessToken(accessToken);
    } catch {
      // Access token expired or missing, try refresh
      if (!refreshToken) {
        throw new UnauthorizedException('Authentication required');
      }

      try {
        const refreshResult =
          await this.adminAuthService.refreshTokens(refreshToken);

        payload = await this.adminAuthService.verifyAccessToken(
          refreshResult.tokens.accessToken,
        );
        refreshedAccessToken = refreshResult.tokens.accessToken;
      } catch (error) {
        if (error instanceof UnauthorizedException) {
          throw new UnauthorizedException('Session expired');
        }
        throw new ServiceUnavailableException(
          'Session verification unavailable',
        );
      }
    }

    // 3. Session Validation in DB
    const adminSession = await this.adminSessionService
      .getAdminSession(payload.sessionId)
      .catch(() => {
        throw new ServiceUnavailableException(
          'Session verification unavailable',
        );
      });

    if (!adminSession || adminSession.admin.id !== payload.sub) {
      throw new UnauthorizedException('Invalid session');
    }

    const active = this.adminSessionService.isSessionActive(
      adminSession.session,
    );
    if (!active) {
      throw new UnauthorizedException('Session expired');
    }

    if (refreshedAccessToken) {
      this.cookieService.setAdminAccessToken(response, refreshedAccessToken);
    }

    const requestUser: AccessAdminAuth = {
      admin: adminSession.admin,
      session: adminSession.session,
    };

    request.user = requestUser;

    return true;
  }
}
