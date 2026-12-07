import type { Request, Response } from 'express';
import {
  ConflictException,
  ForbiddenException,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { OidcAuthService } from '../../oidc-auth.service';
import { CookieService } from '@/libs/modules/cookie/cookie.service';
import { AppConfigService } from '@/libs/modules/app-config/app-config.service';
import { OidcJwksClientService } from '@/libs/auth/oidc-jwks-client.service';
import { OidcIdentityProvisionerService } from '../../oidc-identity-provisioner.service';
import { MergeGuestCartCommand } from '@/modules/cart/application';

describe('OidcAuthService', () => {
  const cookieService = {
    clearOidcSessionCookies: jest.fn(),
    clearGuestTokenCookie: jest.fn(),
    clearOidcPkceCookies: jest.fn(),
    setOidcPkceCookies: jest.fn(),
    setOidcSessionCookies: jest.fn(),
  };

  const appConfig = {
    oidcIssuer: 'http://localhost:3010',
    oidcInternalIssuer: 'http://localhost:3010',
    oidcClientId: 'byte-forge-web',
    oidcRedirectUri: 'http://localhost:3005/api/v1/user/auth/oidc/callback',
    oidcDefaultResource: 'http://localhost:3005',
    oidcPostLogoutRedirectUri: 'http://localhost:3000/',
    oidcHttpTimeoutMs: 10_000,
    frontendUrl: 'http://localhost:3000',
  };

  const jwksClient = {
    verifyAccessToken: jest.fn(),
    verifyIdToken: jest.fn(),
  };

  const oidcProvisioner = {
    provisionFromToken: jest.fn(),
    resolveFromToken: jest.fn(),
  };

  const mergeGuestCart = { execute: jest.fn() };
  let service: OidcAuthService;
  const originalFetch = global.fetch;

  beforeEach(() => {
    jest.clearAllMocks();
    mergeGuestCart.execute.mockReset().mockResolvedValue(undefined);
    oidcProvisioner.provisionFromToken.mockReset().mockResolvedValue({
      id: 'local-buyer',
    });
    global.fetch = jest.fn().mockResolvedValue({ ok: true });
    jwksClient.verifyIdToken.mockResolvedValue({
      payload: { nonce: 'nonce-1', sub: 'user-sub' },
    });
    service = new OidcAuthService(
      appConfig as unknown as AppConfigService,
      cookieService as unknown as CookieService,
      jwksClient as unknown as OidcJwksClientService,
      oidcProvisioner as unknown as OidcIdentityProvisionerService,
      mergeGuestCart as unknown as MergeGuestCartCommand,
    );
  });

  afterEach(() => {
    global.fetch = originalFetch;
  });

  describe('beginLogin', () => {
    it('stores nonce in PKCE cookies and puts it on the authorize URL', () => {
      const res = {} as Response;
      const url = service.beginLogin(res, '/shop');
      const parsed = new URL(url);

      expect(parsed.searchParams.get('nonce')).toBeTruthy();
      expect(cookieService.setOidcPkceCookies).toHaveBeenCalledWith(
        res,
        expect.objectContaining({
          nonce: parsed.searchParams.get('nonce'),
          returnTo: '/shop',
        }),
      );
    });
  });

  describe('completeCallback', () => {
    const pkceCookies = {
      bfOidcVerifier: 'verifier',
      bfOidcState: 'state-1',
      bfOidcNonce: 'nonce-1',
      bfOidcReturnTo: '/shop',
    };
    const req = { cookies: pkceCookies } as unknown as Request;
    const res = {} as Response;

    it('provisions identity before setting session cookies', async () => {
      const callOrder: string[] = [];
      (global.fetch as jest.Mock).mockResolvedValue({
        ok: true,
        json: () =>
          Promise.resolve({
            access_token: 'access-token',
            refresh_token: 'refresh-token',
            id_token: 'id-token',
          }),
      });
      jwksClient.verifyAccessToken.mockResolvedValue({
        payload: {
          sub: 'user-sub',
          email: 'buyer@example.com',
          email_verified: true,
        },
      });
      oidcProvisioner.provisionFromToken.mockImplementation(() => {
        callOrder.push('provision');
        return Promise.resolve({ id: 'local-buyer' });
      });
      cookieService.setOidcSessionCookies.mockImplementation(() => {
        callOrder.push('cookies');
      });

      const redirectUrl = await service.completeCallback(req, res, {
        code: 'auth-code',
        state: 'state-1',
      });

      expect(redirectUrl).toBe('http://localhost:3000/shop');
      expect(callOrder).toEqual(['provision', 'cookies']);
      expect(oidcProvisioner.provisionFromToken).toHaveBeenCalledWith(
        expect.objectContaining({
          sub: 'user-sub',
          email: 'buyer@example.com',
        }),
      );
      expect(jwksClient.verifyIdToken).toHaveBeenCalledWith(
        'id-token',
        'nonce-1',
        'access-token',
      );
      expect(cookieService.setOidcSessionCookies).toHaveBeenCalledWith(res, {
        access_token: 'access-token',
        refresh_token: 'refresh-token',
        id_token: 'id-token',
      });
    });

    function mockSuccessfulTokenExchange() {
      (global.fetch as jest.Mock).mockResolvedValue({
        ok: true,
        json: () =>
          Promise.resolve({
            access_token: 'access-token',
            refresh_token: 'refresh-token',
            id_token: 'id-token',
          }),
      });
      jwksClient.verifyAccessToken.mockResolvedValue({
        payload: {
          sub: 'user-sub',
          email: 'buyer@example.com',
          email_verified: true,
        },
      });
    }

    it('merges the guest cart before clearing its credential and signing in', async () => {
      mockSuccessfulTokenExchange();
      const guestToken = '11111111-1111-4111-8111-111111111111';
      const guestRequest = {
        cookies: { ...pkceCookies, guestToken },
      } as unknown as Request;

      const redirectUrl = await service.completeCallback(guestRequest, res, {
        code: 'auth-code',
        state: 'state-1',
      });

      expect(redirectUrl).toBe('http://localhost:3000/shop');
      expect(mergeGuestCart.execute).toHaveBeenCalledWith(
        'local-buyer',
        guestToken,
      );
      expect(mergeGuestCart.execute.mock.invocationCallOrder[0]).toBeLessThan(
        cookieService.clearGuestTokenCookie.mock.invocationCallOrder[0],
      );
      expect(
        cookieService.clearGuestTokenCookie.mock.invocationCallOrder[0],
      ).toBeLessThan(
        cookieService.setOidcSessionCookies.mock.invocationCallOrder[0],
      );
    });

    it('preserves the guest credential when migration fails', async () => {
      mockSuccessfulTokenExchange();
      mergeGuestCart.execute.mockRejectedValueOnce(new Error('database error'));
      const guestRequest = {
        cookies: {
          ...pkceCookies,
          guestToken: '11111111-1111-4111-8111-111111111111',
        },
      } as unknown as Request;

      const redirectUrl = await service.completeCallback(guestRequest, res, {
        code: 'auth-code',
        state: 'state-1',
      });

      expect(redirectUrl).toBe(
        'http://localhost:3000/login?oidc_error=temporarily_unavailable',
      );
      expect(cookieService.clearGuestTokenCookie).not.toHaveBeenCalled();
      expect(cookieService.setOidcSessionCookies).not.toHaveBeenCalled();
    });

    it('does not merge an invalid guest credential', async () => {
      mockSuccessfulTokenExchange();
      const guestRequest = {
        cookies: { ...pkceCookies, guestToken: 'invalid' },
      } as unknown as Request;

      await service.completeCallback(guestRequest, res, {
        code: 'auth-code',
        state: 'state-1',
      });

      expect(mergeGuestCart.execute).not.toHaveBeenCalled();
      expect(cookieService.clearGuestTokenCookie).toHaveBeenCalledWith(res);
    });

    it.each([
      {
        label: 'generic Error',
        error: new Error('provision failed'),
        code: 'provision_failed',
      },
      {
        label: 'ConflictException',
        error: new ConflictException('Account already linked'),
        code: 'identity_conflict',
      },
      {
        label: 'unverified email',
        error: new UnauthorizedException('Email must be verified'),
        code: 'email_unverified',
      },
      {
        label: 'inactive account',
        error: new ForbiddenException('Account is inactive'),
        code: 'account_inactive',
      },
    ])(
      'maps provision $label to oidc_error=$code without setting cookies',
      async ({ error, code }) => {
        mockSuccessfulTokenExchange();
        oidcProvisioner.provisionFromToken.mockRejectedValue(error);

        const redirectUrl = await service.completeCallback(req, res, {
          code: 'auth-code',
          state: 'state-1',
        });

        expect(redirectUrl).toBe(
          `http://localhost:3000/login?oidc_error=${code}`,
        );
        expect(cookieService.setOidcSessionCookies).not.toHaveBeenCalled();
        expect(cookieService.clearOidcPkceCookies).toHaveBeenCalledWith(res);
      },
    );

    it('maps IdP error to a closed code and does not echo raw strings', async () => {
      const redirectUrl = await service.completeCallback(req, res, {
        error: 'server_error<script>',
      });

      expect(redirectUrl).toBe('http://localhost:3000/login?oidc_error=failed');
      expect(cookieService.clearOidcPkceCookies).toHaveBeenCalledWith(res);
      expect(cookieService.setOidcSessionCookies).not.toHaveBeenCalled();
    });

    it('keeps known IdP error codes', async () => {
      const redirectUrl = await service.completeCallback(req, res, {
        error: 'access_denied',
      });

      expect(redirectUrl).toBe(
        'http://localhost:3000/login?oidc_error=access_denied',
      );
    });

    it('redirects token exchange failures instead of throwing JSON', async () => {
      (global.fetch as jest.Mock).mockResolvedValue({
        ok: false,
        status: 400,
        text: () => Promise.resolve('invalid_grant internals'),
      });

      const redirectUrl = await service.completeCallback(req, res, {
        code: 'auth-code',
        state: 'state-1',
      });

      expect(redirectUrl).toBe(
        'http://localhost:3000/login?oidc_error=token_exchange_failed',
      );
      expect(cookieService.setOidcSessionCookies).not.toHaveBeenCalled();
      expect(cookieService.clearOidcSessionCookies).toHaveBeenCalledWith(res);
    });

    it('redirects when id_token is missing', async () => {
      (global.fetch as jest.Mock).mockResolvedValue({
        ok: true,
        json: () =>
          Promise.resolve({
            access_token: 'access-token',
            refresh_token: 'refresh-token',
          }),
      });

      const redirectUrl = await service.completeCallback(req, res, {
        code: 'auth-code',
        state: 'state-1',
      });

      expect(redirectUrl).toBe(
        'http://localhost:3000/login?oidc_error=token_exchange_failed',
      );
      expect(jwksClient.verifyIdToken).not.toHaveBeenCalled();
      expect(cookieService.setOidcSessionCookies).not.toHaveBeenCalled();
    });

    it('rejects a mismatch between ID and access token subjects', async () => {
      mockSuccessfulTokenExchange();
      jwksClient.verifyIdToken.mockResolvedValue({
        payload: { sub: 'different-user', nonce: 'nonce-1' },
      });
      const redirectUrl = await service.completeCallback(req, res, {
        code: 'auth-code',
        state: 'state-1',
      });
      expect(redirectUrl).toBe(
        'http://localhost:3000/login?oidc_error=token_exchange_failed',
      );
      expect(oidcProvisioner.provisionFromToken).not.toHaveBeenCalled();
      expect(cookieService.setOidcSessionCookies).not.toHaveBeenCalled();
    });

    it('redirects when id_token verification fails', async () => {
      (global.fetch as jest.Mock).mockResolvedValue({
        ok: true,
        json: () =>
          Promise.resolve({
            access_token: 'access-token',
            refresh_token: 'refresh-token',
            id_token: 'id-token',
          }),
      });
      jwksClient.verifyIdToken.mockRejectedValue(new Error('nonce mismatch'));

      const redirectUrl = await service.completeCallback(req, res, {
        code: 'auth-code',
        state: 'state-1',
      });

      expect(redirectUrl).toBe(
        'http://localhost:3000/login?oidc_error=token_exchange_failed',
      );
      expect(cookieService.setOidcSessionCookies).not.toHaveBeenCalled();
    });

    it('redirects when the IdP request times out', async () => {
      const timeout = new Error('The operation was aborted');
      timeout.name = 'TimeoutError';
      (global.fetch as jest.Mock).mockRejectedValue(timeout);

      const redirectUrl = await service.completeCallback(req, res, {
        code: 'auth-code',
        state: 'state-1',
      });

      expect(redirectUrl).toBe(
        'http://localhost:3000/login?oidc_error=token_exchange_failed',
      );
      expect(cookieService.setOidcSessionCookies).not.toHaveBeenCalled();
    });
  });

  describe('refreshSession', () => {
    const req = {
      cookies: { bfRefreshToken: 'existing-refresh' },
    } as unknown as Request;
    const res = {} as Response;

    it('keeps the existing refresh token when no replacement is issued', async () => {
      (global.fetch as jest.Mock).mockResolvedValue({
        ok: true,
        json: () => Promise.resolve({ access_token: 'new-access' }),
      });
      jwksClient.verifyAccessToken.mockResolvedValue({
        payload: { sub: 'user-sub' },
      });
      await service.refreshSession(req, res);
      expect(jwksClient.verifyAccessToken).toHaveBeenCalledWith('new-access');
      expect(cookieService.setOidcSessionCookies).toHaveBeenCalledWith(res, {
        access_token: 'new-access',
        refresh_token: 'existing-refresh',
      });
      expect(oidcProvisioner.provisionFromToken).not.toHaveBeenCalled();
    });

    it('rejects malformed token responses without setting cookies', async () => {
      (global.fetch as jest.Mock).mockResolvedValue({
        ok: true,
        json: () =>
          Promise.resolve({ access_token: 'new-access', expires_in: -1 }),
      });
      await expect(service.refreshSession(req, res)).rejects.toBeInstanceOf(
        ServiceUnavailableException,
      );
      expect(cookieService.setOidcSessionCookies).not.toHaveBeenCalled();
      expect(cookieService.clearOidcSessionCookies).not.toHaveBeenCalled();
    });

    it('rejects an invalid refreshed access token', async () => {
      (global.fetch as jest.Mock).mockResolvedValue({
        ok: true,
        json: () =>
          Promise.resolve({
            access_token: 'invalid-access',
            refresh_token: 'new-refresh',
          }),
      });
      jwksClient.verifyAccessToken.mockRejectedValue(
        new Error('invalid signature'),
      );
      await expect(service.refreshSession(req, res)).rejects.toBeInstanceOf(
        ServiceUnavailableException,
      );
      expect(cookieService.setOidcSessionCookies).not.toHaveBeenCalled();
      expect(cookieService.clearOidcSessionCookies).not.toHaveBeenCalled();
    });

    it('rejects an invalid grant without mutating session cookies', async () => {
      (global.fetch as jest.Mock).mockResolvedValue(
        globalThis.Response.json({ error: 'invalid_grant' }, { status: 400 }),
      );
      await expect(service.refreshSession(req, res)).rejects.toBeInstanceOf(
        UnauthorizedException,
      );
      expect(cookieService.clearOidcSessionCookies).not.toHaveBeenCalled();
      expect(cookieService.setOidcSessionCookies).not.toHaveBeenCalled();
    });

    it.each([400, 401, 429, 500, 503])(
      'preserves cookies after non-grant provider failure (%i)',
      async (status) => {
        (global.fetch as jest.Mock).mockResolvedValue(
          globalThis.Response.json(
            { error: 'temporarily_unavailable' },
            { status },
          ),
        );
        await expect(service.refreshSession(req, res)).rejects.toBeInstanceOf(
          ServiceUnavailableException,
        );
        expect(cookieService.clearOidcSessionCookies).not.toHaveBeenCalled();
        expect(cookieService.setOidcSessionCookies).not.toHaveBeenCalled();
      },
    );

    it.each(['TimeoutError', 'TypeError'])(
      'preserves cookies after provider transport failure (%s)',
      async (name) => {
        const error = new Error('private upstream detail');
        error.name = name;
        (global.fetch as jest.Mock).mockRejectedValue(error);
        await expect(service.refreshSession(req, res)).rejects.toBeInstanceOf(
          ServiceUnavailableException,
        );
        expect(cookieService.clearOidcSessionCookies).not.toHaveBeenCalled();
        expect(cookieService.setOidcSessionCookies).not.toHaveBeenCalled();
      },
    );

    it('does not let a late rejected refresh erase a concurrent rotation', async () => {
      let rejectOldGrant!: (response: globalThis.Response) => void;
      const oldGrant = new Promise<globalThis.Response>((resolve) => {
        rejectOldGrant = resolve;
      });
      (global.fetch as jest.Mock)
        .mockReturnValueOnce(oldGrant)
        .mockResolvedValueOnce(
          globalThis.Response.json({
            access_token: 'new-access',
            refresh_token: 'rotated-refresh',
          }),
        );
      jwksClient.verifyAccessToken.mockResolvedValue({
        payload: { sub: 'user-sub' },
      });
      const oldResponse = {} as Response;
      const newResponse = {} as Response;
      const pending = service.refreshSession(req, oldResponse);
      const rejected = expect(pending).rejects.toBeInstanceOf(
        UnauthorizedException,
      );

      await service.refreshSession(req, newResponse);
      rejectOldGrant(
        globalThis.Response.json({ error: 'invalid_grant' }, { status: 400 }),
      );
      await rejected;

      expect(cookieService.setOidcSessionCookies).toHaveBeenCalledTimes(1);
      expect(cookieService.setOidcSessionCookies).toHaveBeenCalledWith(
        newResponse,
        {
          access_token: 'new-access',
          refresh_token: 'rotated-refresh',
        },
      );
      expect(cookieService.clearOidcSessionCookies).not.toHaveBeenCalled();
    });

    it('keeps successful refresh rotation authoritative', async () => {
      (global.fetch as jest.Mock).mockResolvedValue(
        globalThis.Response.json({
          access_token: 'new-access',
          refresh_token: 'rotated-refresh',
        }),
      );
      jwksClient.verifyAccessToken.mockResolvedValue({
        payload: { sub: 'user-sub' },
      });
      await service.refreshSession(req, res);
      expect(cookieService.setOidcSessionCookies).toHaveBeenCalledWith(res, {
        access_token: 'new-access',
        refresh_token: 'rotated-refresh',
      });
      expect(cookieService.clearOidcSessionCookies).not.toHaveBeenCalled();
    });
  });

  describe('federated logout', () => {
    it('returns auto-submit HTML without id_token_hint and clears local cookies', async () => {
      const req = {
        cookies: {
          bfIdToken: 'id-token.jwt',
          bfRefreshToken: 'refresh-token',
        },
      } as unknown as Request;
      const res = {} as Response;

      const html = await service.completeFederatedLogout(req, res);

      expect(cookieService.clearOidcSessionCookies).toHaveBeenCalledWith(res);
      expect(cookieService.clearOidcPkceCookies).toHaveBeenCalledWith(res);
      expect(cookieService.clearGuestTokenCookie).toHaveBeenCalledWith(res);
      expect(html).toContain('action="http://localhost:3010/session/end"');
      expect(html).not.toContain('id_token_hint');
      expect(html).not.toContain('id-token.jwt');
      expect(html).toContain('name="client_id" value="byte-forge-web"');
      expect(html).toMatch(/name="state" value="browser\.[^"]+"/);
      expect(html).toContain(
        'name="post_logout_redirect_uri" value="http://localhost:3000/"',
      );
      expect(html).toContain("document.getElementById('bf-logout').submit()");
      expect(global.fetch).toHaveBeenCalledWith(
        'http://localhost:3010/token/revocation',
        expect.objectContaining({ method: 'POST' }),
      );
    });

    it('omits id_token_hint field when cookie is absent', async () => {
      const req = { cookies: {} } as unknown as Request;
      const res = {} as Response;

      const html = await service.completeFederatedLogout(req, res);

      expect(html).not.toContain('id_token_hint');
      expect(html).toContain('name="client_id" value="byte-forge-web"');
    });

    it('prefixes state with all. when allDevices is set', async () => {
      const req = {
        cookies: {},
        body: { allDevices: '1' },
      } as unknown as Request;
      const res = {} as Response;

      const html = await service.completeFederatedLogout(req, res);

      expect(html).toMatch(/name="state" value="all\.[^"]+"/);
    });

    it('beginFederatedLogout builds URL with client_id for legacy callers', () => {
      const req = {
        cookies: { bfIdToken: 'id-token.jwt' },
      } as unknown as Request;
      const res = {} as Response;

      const url = service.beginFederatedLogout(req, res);

      expect(cookieService.clearOidcSessionCookies).toHaveBeenCalledWith(res);
      const parsed = new URL(url);
      expect(parsed.searchParams.get('id_token_hint')).toBeNull();
      expect(parsed.searchParams.get('client_id')).toBe('byte-forge-web');
      expect(parsed.searchParams.get('post_logout_redirect_uri')).toBe(
        'http://localhost:3000/',
      );
    });

    it('endLocalSession clears OIDC cookies without building redirect', () => {
      const res = {} as Response;
      service.endLocalSession(res);
      expect(cookieService.clearGuestTokenCookie).toHaveBeenCalledWith(res);
      expect(cookieService.clearOidcSessionCookies).toHaveBeenCalledWith(res);
      expect(cookieService.clearOidcPkceCookies).toHaveBeenCalledWith(res);
    });
  });
});
