import {
  Injectable,
  Logger,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import type { Request, Response } from 'express';
import {
  generateCodeChallenge,
  generateCodeVerifier,
  generateOidcNonce,
  generateOidcState,
} from '@/libs/auth/oidc/oidc-pkce.util';
import {
  buildFrontendRedirect,
  safeReturnTo,
} from '@/libs/auth/oidc/oidc-return-to.util';
import {
  buildOidcLoginErrorUrl,
  mapOidcProvisionFailure,
} from '@/libs/auth/oidc/oidc-callback-error.util';
import { buildOidcAccessTokenContext } from '@/libs/auth/oidc/build-oidc-access-token-context';
import { OidcJwksClientService } from '@/libs/auth/oidc-jwks-client.service';
import type { OidcTokenResponse } from '@/libs/auth/oidc/oidc-token.types';
import { CookieService } from '@/libs/modules/cookie/cookie.service';
import { AppConfigService } from '@/libs/modules/app-config/app-config.service';
import { OidcIdentityProvisionerService } from './oidc-identity-provisioner.service';
import { MergeGuestCartCommand } from '@/modules/cart/application';
import { isUuid } from '@/libs/utils/is-uuid.util';

const PKCE_COOKIE_MAX_AGE_MS = 10 * 60 * 1000;

type OidcCallbackQuery = {
  code?: string;
  state?: string;
  error?: string;
  error_description?: string;
};

@Injectable()
export class OidcAuthService {
  private readonly logger = new Logger(OidcAuthService.name);

  constructor(
    private readonly appConfig: AppConfigService,
    private readonly cookieService: CookieService,
    private readonly jwksClient: OidcJwksClientService,
    private readonly oidcProvisioner: OidcIdentityProvisionerService,
    private readonly mergeGuestCart: MergeGuestCartCommand,
  ) {}

  beginLogin(res: Response, returnTo?: string): string {
    const verifier = generateCodeVerifier();
    const state = generateOidcState();
    const nonce = generateOidcNonce();
    const authorizeUrl = this.buildAuthorizeUrl(verifier, state, nonce);

    this.cookieService.setOidcPkceCookies(res, {
      verifier,
      state,
      nonce,
      returnTo: safeReturnTo(returnTo),
      maxAgeMs: PKCE_COOKIE_MAX_AGE_MS,
    });

    return authorizeUrl;
  }

  async completeCallback(
    req: Request,
    res: Response,
    query: OidcCallbackQuery,
  ): Promise<string> {
    const frontendUrl = this.appConfig.frontendUrl;

    if (query.error) {
      this.cookieService.clearOidcPkceCookies(res);
      return buildOidcLoginErrorUrl(frontendUrl, query.error);
    }

    if (!query.code || !query.state) {
      this.cookieService.clearOidcPkceCookies(res);
      return buildOidcLoginErrorUrl(frontendUrl, 'failed');
    }

    const pkce = this.readPkceCookies(req);
    if (
      !pkce.verifier ||
      !pkce.state ||
      !pkce.nonce ||
      pkce.state !== query.state
    ) {
      this.cookieService.clearOidcPkceCookies(res);
      return buildOidcLoginErrorUrl(frontendUrl, 'failed');
    }

    try {
      const tokens = await this.exchangeAuthorizationCode(
        query.code,
        pkce.verifier,
      );

      if (!tokens.id_token?.trim()) {
        this.cookieService.clearOidcPkceCookies(res);
        this.cookieService.clearOidcSessionCookies(res);
        return buildOidcLoginErrorUrl(frontendUrl, 'token_exchange_failed');
      }

      const { payload: identity } = await this.jwksClient.verifyIdToken(
        tokens.id_token,
        pkce.nonce,
        tokens.access_token,
      );

      const context = await this.verifyAccessTokenContext(tokens.access_token);
      if (context.sub !== identity.sub) {
        throw new UnauthorizedException('OIDC token subject mismatch');
      }

      let user: Awaited<
        ReturnType<OidcIdentityProvisionerService['provisionFromToken']>
      >;
      try {
        user = await this.oidcProvisioner.provisionFromToken(context);
      } catch (error) {
        this.cookieService.clearOidcPkceCookies(res);
        return buildOidcLoginErrorUrl(
          frontendUrl,
          mapOidcProvisionFailure(error),
        );
      }

      const guestToken: unknown = req.cookies?.guestToken;
      if (typeof guestToken === 'string' && isUuid(guestToken)) {
        try {
          await this.mergeGuestCart.execute(user.id, guestToken);
        } catch {
          // Do not consume the browser's guest credential on a failed merge.
          this.logger.warn('Guest cart migration failed during OIDC login');
          this.cookieService.clearOidcPkceCookies(res);
          return buildOidcLoginErrorUrl(frontendUrl, 'temporarily_unavailable');
        }
      }

      this.cookieService.clearGuestTokenCookie(res);
      this.cookieService.setOidcSessionCookies(res, tokens);
      this.cookieService.clearOidcPkceCookies(res);

      return buildFrontendRedirect(frontendUrl, pkce.returnTo);
    } catch {
      this.cookieService.clearOidcPkceCookies(res);
      this.cookieService.clearOidcSessionCookies(res);
      return buildOidcLoginErrorUrl(frontendUrl, 'token_exchange_failed');
    }
  }

  async refreshSession(req: Request, res: Response): Promise<void> {
    const refreshToken: unknown = req.cookies?.bfRefreshToken;
    if (typeof refreshToken !== 'string' || !refreshToken.trim()) {
      throw new UnauthorizedException('No OIDC refresh token provided');
    }

    // Never mutate session cookies on a failed refresh. The request may
    // carry an older token than a concurrent successful rotation or login.
    // A rejected grant still returns 401; it does not authorize the request.
    const tokens = await this.refreshTokens(refreshToken.trim());

    try {
      await this.verifyAccessTokenContext(tokens.access_token);
    } catch {
      // The provider issued an unverifiable token. Do not install it or
      // destroy existing cookies because of an upstream response failure.
      throw new ServiceUnavailableException(
        'OIDC token verification unavailable',
      );
    }
    this.cookieService.setOidcSessionCookies(res, {
      ...tokens,
      refresh_token: tokens.refresh_token ?? refreshToken.trim(),
    });
  }

  /**
   * RP-initiated logout: clear Byte Forge cookies, revoke IdP refresh token,
   * then return HTML that auto-submits to the IdP `end_session_endpoint`.
   *
   * `state` prefix tells Aponika whether to revoke only this hosted session
   * (`browser.`) or every device (`all.`).
   */
  async completeFederatedLogout(req: Request, res: Response): Promise<string> {
    const refreshToken = (
      req.cookies?.bfRefreshToken as string | undefined
    )?.trim();

    this.cookieService.clearOidcSessionCookies(res);
    this.cookieService.clearOidcPkceCookies(res);
    this.cookieService.clearGuestTokenCookie(res);

    if (refreshToken) {
      await this.revokeRefreshToken(refreshToken);
    }

    const issuer = this.appConfig.oidcIssuer.replace(/\/$/, '');
    const endSessionEndpoint = `${issuer}/session/end`;
    const statePrefix = this.isAllDevicesFederatedLogout(req)
      ? 'all.'
      : 'browser.';
    const state = `${statePrefix}${randomUUID()}`;
    const postLogoutRedirectUri = this.appConfig.oidcPostLogoutRedirectUri;
    const clientId = this.appConfig.oidcClientId;

    return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <title>Signing out</title>
</head>
<body>
  <p>Signing you out…</p>
  <form id="bf-logout" method="get" action="${escapeHtmlAttr(endSessionEndpoint)}">
    <input type="hidden" name="client_id" value="${escapeHtmlAttr(clientId)}" />
    <input type="hidden" name="post_logout_redirect_uri" value="${escapeHtmlAttr(postLogoutRedirectUri)}" />
    <input type="hidden" name="state" value="${escapeHtmlAttr(state)}" />
  </form>
  <script>document.getElementById('bf-logout').submit();</script>
</body>
</html>`;
  }

  /** @deprecated Use completeFederatedLogout — kept for tests building URL params. */
  beginFederatedLogout(req: Request, res: Response, returnTo?: string): string;
  beginFederatedLogout(_req: Request, res: Response): string {
    this.cookieService.clearOidcSessionCookies(res);
    this.cookieService.clearOidcPkceCookies(res);
    this.cookieService.clearGuestTokenCookie(res);

    const postLogoutRedirectUri = this.appConfig.oidcPostLogoutRedirectUri;
    const issuer = this.appConfig.oidcIssuer.replace(/\/$/, '');
    const params = new URLSearchParams({
      client_id: this.appConfig.oidcClientId,
      post_logout_redirect_uri: postLogoutRedirectUri,
      state: randomUUID(),
    });

    return `${issuer}/session/end?${params.toString()}`;
  }

  /** Clear storefront credentials; IdP session may remain (fast re-login). */
  endLocalSession(res: Response): void {
    this.cookieService.clearOidcSessionCookies(res);
    this.cookieService.clearOidcPkceCookies(res);
    this.cookieService.clearGuestTokenCookie(res);
  }

  private isAllDevicesFederatedLogout(req: Request): boolean {
    const raw =
      (req.body as Record<string, unknown> | undefined)?.allDevices ??
      req.query?.allDevices;
    return raw === true || raw === '1' || raw === 'true';
  }

  private async verifyAccessTokenContext(accessToken: string) {
    const { payload } = await this.jwksClient.verifyAccessToken(accessToken);
    return buildOidcAccessTokenContext(payload, {
      issuer: this.appConfig.oidcIssuer,
      audience: this.appConfig.oidcDefaultResource,
    });
  }

  private buildAuthorizeUrl(
    verifier: string,
    state: string,
    nonce: string,
  ): string {
    const issuer = this.appConfig.oidcIssuer.replace(/\/$/, '');
    const challenge = generateCodeChallenge(verifier);
    const search = new URLSearchParams({
      client_id: this.appConfig.oidcClientId,
      redirect_uri: this.appConfig.oidcRedirectUri,
      response_type: 'code',
      scope: 'openid profile email offline_access',
      prompt: 'consent',
      code_challenge: challenge,
      code_challenge_method: 'S256',
      state,
      nonce,
    });

    search.set('resource', this.appConfig.oidcDefaultResource);

    return `${issuer}/auth?${search.toString()}`;
  }

  private async exchangeAuthorizationCode(
    code: string,
    verifier: string,
  ): Promise<OidcTokenResponse> {
    const issuer = this.appConfig.oidcInternalIssuer.replace(/\/$/, '');
    const body = new URLSearchParams({
      grant_type: 'authorization_code',
      client_id: this.appConfig.oidcClientId,
      redirect_uri: this.appConfig.oidcRedirectUri,
      code,
      code_verifier: verifier,
    });

    return this.requestTokens(issuer, body, 'token exchange');
  }

  private async refreshTokens(
    refreshToken: string,
  ): Promise<OidcTokenResponse> {
    const issuer = this.appConfig.oidcInternalIssuer.replace(/\/$/, '');
    const body = new URLSearchParams({
      grant_type: 'refresh_token',
      client_id: this.appConfig.oidcClientId,
      refresh_token: refreshToken,
    });

    return this.requestTokens(issuer, body, 'refresh');
  }

  private async requestTokens(
    issuer: string,
    body: URLSearchParams,
    operation: 'token exchange' | 'refresh',
  ): Promise<OidcTokenResponse> {
    const response = await this.oidcFetch(`${issuer}/token`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body,
    });

    if (!response.ok) {
      this.logger.warn(`OIDC ${operation} failed (${response.status})`);
      const payload: unknown = await response.json().catch(() => undefined);
      if (
        (response.status === 400 || response.status === 401) &&
        typeof payload === 'object' &&
        payload !== null &&
        'error' in payload &&
        payload.error === 'invalid_grant'
      ) {
        throw new UnauthorizedException('OIDC grant rejected');
      }
      throw new ServiceUnavailableException('OIDC token service unavailable');
    }

    try {
      const payload: unknown = await response.json();
      return parseOidcTokenResponse(payload);
    } catch {
      throw new ServiceUnavailableException('Invalid OIDC token response');
    }
  }

  private async revokeRefreshToken(refreshToken: string): Promise<void> {
    const issuer = this.appConfig.oidcInternalIssuer.replace(/\/$/, '');
    const body = new URLSearchParams({
      client_id: this.appConfig.oidcClientId,
      token: refreshToken,
      token_type_hint: 'refresh_token',
    });

    try {
      const response = await this.oidcFetch(`${issuer}/token/revocation`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body,
      });
      if (!response.ok) {
        this.logger.warn(
          `OIDC refresh token revocation failed (${response.status}); continuing end_session`,
        );
      }
    } catch {
      this.logger.warn(
        'OIDC refresh token revocation failed; continuing end_session',
      );
    }
  }

  private async oidcFetch(
    url: string,
    init: RequestInit,
  ): Promise<globalThis.Response> {
    try {
      return await fetch(url, {
        ...init,
        redirect: 'error',
        signal: AbortSignal.timeout(this.appConfig.oidcHttpTimeoutMs),
      });
    } catch (error) {
      if (isAbortOrTimeout(error)) {
        throw new ServiceUnavailableException(
          'OIDC identity provider timed out',
        );
      }
      throw new ServiceUnavailableException(
        'OIDC identity provider unavailable',
      );
    }
  }

  private readPkceCookies(req: Request): {
    verifier?: string;
    state?: string;
    nonce?: string;
    returnTo?: string;
  } {
    return {
      verifier: req.cookies?.bfOidcVerifier as string | undefined,
      state: req.cookies?.bfOidcState as string | undefined,
      nonce: req.cookies?.bfOidcNonce as string | undefined,
      returnTo: req.cookies?.bfOidcReturnTo as string | undefined,
    };
  }
}

function parseOidcTokenResponse(value: unknown): OidcTokenResponse {
  if (
    !value ||
    typeof value !== 'object' ||
    !('access_token' in value) ||
    typeof value.access_token !== 'string' ||
    !value.access_token.trim()
  ) {
    throw new UnauthorizedException('Invalid OIDC token response');
  }
  const tokens: OidcTokenResponse = { access_token: value.access_token };
  for (const name of ['refresh_token', 'id_token'] as const) {
    if (!(name in value)) continue;
    const token = (value as Record<string, unknown>)[name];
    if (typeof token !== 'string' || !token.trim()) {
      throw new UnauthorizedException('Invalid OIDC token response');
    }
    tokens[name] = token;
  }
  if ('expires_in' in value) {
    if (
      typeof value.expires_in !== 'number' ||
      !Number.isSafeInteger(value.expires_in) ||
      value.expires_in <= 0 ||
      value.expires_in > Number.MAX_SAFE_INTEGER / 1000
    ) {
      throw new UnauthorizedException('Invalid OIDC token lifetime');
    }
    tokens.expires_in = value.expires_in;
  }
  if ('token_type' in value) {
    if (
      typeof value.token_type !== 'string' ||
      value.token_type.toLowerCase() !== 'bearer'
    ) {
      throw new UnauthorizedException('Invalid OIDC token type');
    }
    tokens.token_type = value.token_type;
  }
  return tokens;
}

function isAbortOrTimeout(error: unknown): boolean {
  return (
    error instanceof Error &&
    (error.name === 'TimeoutError' || error.name === 'AbortError')
  );
}

function escapeHtmlAttr(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;');
}
