import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { Request } from 'express';
import { OidcJwksClientService } from '@/libs/auth/oidc-jwks-client.service';
import { AppConfigService } from '@/libs/modules/app-config/app-config.service';
import { assertUserCsrfToken } from '@/libs/security/csrf';
import { buildOidcAccessTokenContext } from '@/libs/auth/oidc/build-oidc-access-token-context';
import { RequestWithOidcAccessToken } from '@/libs/types/oidc-access-token.type';

export const BF_ACCESS_TOKEN_COOKIE = 'bfAccessToken';

function extractBearerToken(
  request: Request,
  cookieNames: string[] = [BF_ACCESS_TOKEN_COOKIE],
): string | null {
  const header = request.headers.authorization;
  if (header?.startsWith('Bearer ')) {
    const token = header.slice('Bearer '.length).trim();
    if (token.length > 0) {
      return token;
    }
  }

  for (const name of cookieNames) {
    const cookieToken: unknown = request.cookies?.[name];
    if (typeof cookieToken === 'string' && cookieToken.trim()) {
      return cookieToken.trim();
    }
  }

  return null;
}

@Injectable()
export class JwtResourceGuard implements CanActivate {
  constructor(
    private readonly jwksClient: OidcJwksClientService,
    private readonly appConfig: AppConfigService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context
      .switchToHttp()
      .getRequest<Request & RequestWithOidcAccessToken>();

    const token = extractBearerToken(request);
    if (!token) {
      throw new UnauthorizedException('Bearer token required');
    }

    // An explicitly supplied bearer token is not an ambient cookie credential.
    if (
      !request.headers.authorization?.startsWith('Bearer ') ||
      !request.headers.authorization.slice('Bearer '.length).trim()
    ) {
      assertUserCsrfToken(request, this.appConfig.allowedOrigins, false);
    }

    try {
      const { payload } = await this.jwksClient.verifyAccessToken(token);

      if (!payload.sub || typeof payload.sub !== 'string') {
        throw new UnauthorizedException('Invalid access token');
      }

      request.oidcAccessToken = buildOidcAccessTokenContext(payload, {
        issuer: this.appConfig.oidcIssuer,
        audience: this.appConfig.oidcDefaultResource,
      });
      return true;
    } catch (error) {
      if (
        error instanceof UnauthorizedException ||
        error instanceof ServiceUnavailableException
      ) {
        throw error;
      }

      throw new ServiceUnavailableException(
        'OIDC token verification unavailable',
      );
    }
  }
}
