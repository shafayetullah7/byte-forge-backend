import { createRemoteJWKSet, errors, jwtVerify } from 'jose';
import {
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import {
  OidcJwksClientService,
  OIDC_JWT_ALGORITHMS,
} from '../../oidc-jwks-client.service';

jest.mock('jose', () => {
  const actual = jest.requireActual<typeof import('jose')>('jose');
  return {
    ...actual,
    jwtVerify: jest.fn(),
    createRemoteJWKSet: jest.fn(() => jest.fn()),
  };
});

describe('OidcJwksClientService', () => {
  const jwtVerifyMock = jest.mocked(jwtVerify);

  const service = new OidcJwksClientService({
    oidcInternalIssuer: 'http://localhost:3010',
    oidcIssuer: 'http://localhost:3010',
    oidcDefaultResource: 'http://localhost:3005',
    oidcClientId: 'byte-forge-web',
  } as never);

  beforeEach(() => {
    jwtVerifyMock.mockReset();
    jwtVerifyMock.mockResolvedValue({
      payload: { sub: 'user-1' },
      protectedHeader: { alg: 'RS256' },
    });
  });

  it('requires authorized party for ID tokens with multiple audiences', async () => {
    jwtVerifyMock.mockResolvedValue({
      payload: {
        sub: 'user-1',
        nonce: 'nonce',
        aud: ['byte-forge-web', 'other-client'],
      },
      protectedHeader: { alg: 'RS256' },
    });
    await expect(
      service.verifyIdToken('token', 'nonce', 'access'),
    ).rejects.toThrow('id_token azp mismatch');
  });

  it('reuses the verifier after signature failures', async () => {
    service.invalidateCache();
    const createVerifier = jest.mocked(createRemoteJWKSet);
    createVerifier.mockClear();
    jwtVerifyMock.mockRejectedValue(
      new errors.JWSSignatureVerificationFailed(),
    );

    await expect(service.verifyAccessToken('invalid-one')).rejects.toThrow();
    await expect(service.verifyAccessToken('invalid-two')).rejects.toThrow();
    expect(jwtVerifyMock).toHaveBeenCalledTimes(2);
    expect(createVerifier).toHaveBeenCalledTimes(1);
    expect(createVerifier).toHaveBeenCalledWith(
      expect.any(URL),
      expect.objectContaining({ cooldownDuration: 30_000 }),
    );
  });

  it('verifies access tokens with RS256 only', async () => {
    await service.verifyAccessToken('token');

    expect(jwtVerifyMock).toHaveBeenCalledWith(
      'token',
      expect.anything(),
      expect.objectContaining({
        algorithms: [...OIDC_JWT_ALGORITHMS],
        audience: 'http://localhost:3005',
        requiredClaims: ['sub', 'exp'],
      }),
    );
  });

  describe('online access token status', () => {
    const online = new OidcJwksClientService({
      oidcInternalIssuer: 'http://localhost:3010',
      oidcIssuer: 'http://localhost:3010',
      oidcDefaultResource: 'http://localhost:3005',
      oidcRequireOnlineTokenStatus: true,
      oidcHttpTimeoutMs: 1000,
    } as never);

    afterEach(() => jest.restoreAllMocks());

    it('checks every verified access token without caching the result', async () => {
      const request = jest
        .spyOn(globalThis, 'fetch')
        .mockResolvedValue(new Response(null, { status: 204 }));
      await online.verifyAccessToken('token');
      await online.verifyAccessToken('token');
      expect(request).toHaveBeenCalledTimes(2);
      expect(request.mock.calls[0]?.[1]?.signal).toBeInstanceOf(AbortSignal);
      expect(request).toHaveBeenCalledWith(
        new URL('http://localhost:3010/api/v1/oauth/token/status'),
        expect.objectContaining({
          method: 'POST',
          headers: { Authorization: 'Bearer token' },
          redirect: 'error',
          cache: 'no-store',
        }),
      );
    });

    it('rejects revoked credentials', async () => {
      jest
        .spyOn(globalThis, 'fetch')
        .mockResolvedValue(new Response(null, { status: 401 }));
      await expect(online.verifyAccessToken('token')).rejects.toBeInstanceOf(
        UnauthorizedException,
      );
    });

    it.each([200, 403, 404, 429, 500, 503])(
      'fails closed on unexpected status %s',
      async (status) => {
        jest
          .spyOn(globalThis, 'fetch')
          .mockResolvedValue(new Response(null, { status }));
        await expect(online.verifyAccessToken('token')).rejects.toBeInstanceOf(
          ServiceUnavailableException,
        );
      },
    );

    it('fails closed when issuer is unreachable', async () => {
      jest
        .spyOn(globalThis, 'fetch')
        .mockRejectedValue(new Error('unavailable'));
      await expect(online.verifyAccessToken('token')).rejects.toBeInstanceOf(
        ServiceUnavailableException,
      );
    });

    it('does not send a locally invalid token to the issuer', async () => {
      const request = jest.spyOn(globalThis, 'fetch');
      jwtVerifyMock.mockRejectedValue(
        new errors.JWSSignatureVerificationFailed(),
      );
      await expect(online.verifyAccessToken('token')).rejects.toBeInstanceOf(
        UnauthorizedException,
      );
      expect(request).not.toHaveBeenCalled();
    });
  });

  it('rejects invalid signatures as unauthorized', async () => {
    jwtVerifyMock.mockRejectedValue(
      new errors.JWSSignatureVerificationFailed(),
    );
    await expect(service.verifyAccessToken('token')).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
  });

  it.each([
    new errors.JWKSTimeout(),
    new errors.JOSEError('Remote JWKS request failed'),
    new TypeError('Fetch failed'),
  ])('classifies key retrieval failures as unavailable: %s', async (error) => {
    jwtVerifyMock.mockRejectedValue(error);
    await expect(service.verifyAccessToken('token')).rejects.toBeInstanceOf(
      ServiceUnavailableException,
    );
  });
});
