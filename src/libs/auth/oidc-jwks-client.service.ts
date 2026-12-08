import { createRemoteJWKSet, errors, jwtVerify } from 'jose';
import {
  Injectable,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { AppConfigService } from '@/libs/modules/app-config/app-config.service';
import { assertOidcAtHash } from '@/libs/auth/oidc/oidc-id-token-hash.util';

const DEFAULT_CACHE_TTL_MS = 15 * 60 * 1000;
export const OIDC_JWT_ALGORITHMS = ['RS256'] as const;

@Injectable()
export class OidcJwksClientService {
  private cachedJwks: ReturnType<typeof createRemoteJWKSet> | null = null;
  private cacheExpiresAt = 0;

  constructor(private readonly appConfig: AppConfigService) {}

  get jwksUrl(): string {
    return new URL('/jwks', this.appConfig.oidcInternalIssuer).toString();
  }

  async verifyAccessToken(
    token: string,
    audience?: string,
  ): Promise<{
    payload: Awaited<ReturnType<typeof jwtVerify>>['payload'];
  }> {
    const expectedAudience = audience ?? this.appConfig.oidcDefaultResource;
    const { payload } = await this.verifySignedJwt(token, expectedAudience);
    if (this.appConfig.oidcRequireOnlineTokenStatus) {
      await this.assertOnlineTokenStatus(token);
    }
    return { payload };
  }

  async verifyIdToken(
    token: string,
    expectedNonce: string,
    accessToken: string,
  ): Promise<{
    payload: Awaited<ReturnType<typeof jwtVerify>>['payload'];
  }> {
    const { payload, protectedHeader } = await this.verifySignedJwt(
      token,
      this.appConfig.oidcClientId,
    );

    if (payload.nonce !== expectedNonce) {
      throw new UnauthorizedException('id_token nonce mismatch');
    }

    const azp = payload.azp;
    if (
      (azp !== undefined && azp !== this.appConfig.oidcClientId) ||
      (Array.isArray(payload.aud) &&
        payload.aud.length > 1 &&
        azp !== this.appConfig.oidcClientId)
    ) {
      throw new UnauthorizedException('id_token azp mismatch');
    }

    const atHash = payload.at_hash;
    if (atHash !== undefined && typeof atHash !== 'string') {
      throw new UnauthorizedException('Invalid id_token at_hash');
    }
    if (typeof atHash === 'string') {
      const alg =
        typeof protectedHeader.alg === 'string' ? protectedHeader.alg : 'RS256';
      assertOidcAtHash(accessToken, atHash, alg);
    }

    return { payload };
  }

  invalidateCache(): void {
    this.cachedJwks = null;
    this.cacheExpiresAt = 0;
  }

  private async assertOnlineTokenStatus(token: string): Promise<void> {
    let response: Response;
    try {
      response = await fetch(
        new URL(
          '/api/v1/oauth/token/status',
          this.appConfig.oidcInternalIssuer,
        ),
        {
          method: 'POST',
          headers: { Authorization: `Bearer ${token}` },
          redirect: 'error',
          cache: 'no-store',
          signal: AbortSignal.timeout(
            this.appConfig.oidcHttpTimeoutMs ?? 10_000,
          ),
        },
      );
    } catch {
      throw new ServiceUnavailableException(
        'OIDC access token status unavailable',
      );
    }
    if (response.status === 204) return;
    if (response.status === 401)
      throw new UnauthorizedException('Invalid or revoked access token');
    throw new ServiceUnavailableException(
      'OIDC access token status unavailable',
    );
  }

  private async verifySignedJwt(
    token: string,
    audience: string,
  ): Promise<Awaited<ReturnType<typeof jwtVerify>>> {
    const options = {
      issuer: this.appConfig.oidcIssuer,
      audience,
      algorithms: [...OIDC_JWT_ALGORITHMS],
      requiredClaims: ['sub', 'exp'],
    };

    // jose handles unknown-key rotation using its own cooldown. Invalid
    // signatures must not trigger an unconditional remote key-set reload.
    try {
      return await jwtVerify(token, this.getVerifier(), options);
    } catch (error) {
      if (
        error instanceof errors.JWTExpired ||
        error instanceof errors.JWTClaimValidationFailed ||
        error instanceof errors.JWTInvalid ||
        error instanceof errors.JWSInvalid ||
        error instanceof errors.JWSSignatureVerificationFailed ||
        error instanceof errors.JOSEAlgNotAllowed ||
        error instanceof errors.JWKSNoMatchingKey
      ) {
        throw new UnauthorizedException('Invalid or expired token');
      }
      // Remote JWKS failures, malformed key sets and unexpected infrastructure
      // errors must fail closed without misclassifying the user's credentials.
      throw new ServiceUnavailableException(
        'OIDC token verification unavailable',
      );
    }
  }

  private getVerifier(): ReturnType<typeof createRemoteJWKSet> {
    if (this.cachedJwks && Date.now() < this.cacheExpiresAt) {
      return this.cachedJwks;
    }

    this.cachedJwks = createRemoteJWKSet(new URL(this.jwksUrl), {
      timeoutDuration: this.appConfig.oidcHttpTimeoutMs ?? 10_000,
      cooldownDuration: 30_000,
      cacheMaxAge: DEFAULT_CACHE_TTL_MS,
    });
    this.cacheExpiresAt = Date.now() + DEFAULT_CACHE_TTL_MS;
    return this.cachedJwks;
  }
}
