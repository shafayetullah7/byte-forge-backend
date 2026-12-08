# Auth module

User OIDC login (Aponika IdP) and admin local email/password auth.

## User auth (OIDC-only)

| Method | Path | Description |
|--------|------|-------------|
| `GET` | `v1/user/auth/oidc/login` | Redirect to Aponika authorize (`UserOidcController`) |
| `GET` | `v1/user/auth/oidc/callback` | Code exchange, **provision identity**, then set `bfAccessToken` / `bfRefreshToken` cookies |
| `POST` | `v1/user/auth/oidc/refresh` | Refresh OIDC tokens (no identity provisioning). CSRF required. |
| `GET` | `v1/user/auth/oidc-check` | Resolve linked local user from access token (read-only) |
| `POST` | `v1/user/auth/logout` | Soft logout — clear BF cookies only (token-refresh 401). CSRF required. Does not hit `end_session`. |
| `POST` | `v1/user/auth/oidc/logout` | Federated logout — HTML auto-submit to Aponika `end_session`. Form `allDevices=1` → `state=all.*` (every hosted session); otherwise `state=browser.*` (this browser). CSRF required. `GET` returns 405. |

**Services:** `OidcAuthService`, `OidcIdentityProvisionerService`

**Guards (global):** `UserAuthGuard` (OIDC JWT/cookies), `CartAccessGuard` (OIDC + guest token), `VerifiedUserAuthGuard`

User email lives on `users.email`. Aponika `sub` maps via `user_identities`.

### Email linking contract (`email_verified`)

Linking a new Aponika `sub` to a Byte Forge user **requires** IdP `email_verified === true`. Unverified emails never create a `user_identities` row and never match an existing `users.email`. Treat Aponika `email_verified` as a security boundary: if the IdP ever asserts it without proof, that is account takeover.

On later logins, if the access token email is **verified** and differs from `users.email`, the local email is updated so order/notification mail follows the IdP. If that address already belongs to another user, provision fails (`oidc_error=provision_failed`). Unverified token emails never overwrite `users.email`.

### OIDC identity linking

| Step | `provisionFromToken` (write) | `resolveFromToken` (read) |
|------|------------------------------|---------------------------|
| OIDC callback | Yes — sole link point; runs **before** cookies are set | No |
| `oidc-check` | No | Yes — 401 if not linked |
| `UserAuthGuard`, `CartAccessGuard` | No | Yes — 401 if not linked |
| `oidc/refresh` | No | No — token rotation only |

Unlinked users (e.g. pre-deploy cookies) get 401 until they complete OIDC login again. Callback provision failure redirects to `/login?oidc_error=provision_failed` without setting session cookies. IdP `error` values are mapped to a closed set (`access_denied`, `login_required`, `temporarily_unavailable`, `provision_failed`, `token_exchange_failed`, `failed`). Token exchange failures redirect to `oidc_error=token_exchange_failed` instead of JSON.

Federated logout does not send `id_token_hint` (no JWT in the query string). `client_id` + `post_logout_redirect_uri` plus the IdP session cookie are enough.

Authorize `nonce` is stored in an httpOnly cookie and checked against the `id_token` after code exchange (JWKS, `aud` = client id, optional `at_hash` / `azp`). IdP HTTP calls use `OIDC_HTTP_TIMEOUT_MS` (default 10s). Production requires explicit `OIDC_*` URLs (no localhost defaults).

`oidc-check` is a custom BFF session probe for SSR + HTTP-only cookies (not OIDC UserInfo).

## Admin auth (local)

| Method | Path | Description |
|--------|------|-------------|
| `POST` | `v1/admin/auth/login` | Email/password login |
| `POST` | `v1/admin/auth/register/request-otp` | Gatekeeper OTP flow |
| `POST` | `v1/admin/auth/register` | Complete admin registration |
| `GET` | `v1/admin/auth/check` | Check authenticated admin session |
| `POST` | `v1/admin/auth/refresh` | Refresh admin cookies; CSRF required |
| `POST` | `v1/admin/auth/logout` | End admin session |

**Services:** `AdminAuthService`, `AdminLocalAuthService`, `AdminSessionService`, `AdminRegistrationService`

**Guard:** `AdminAuthGuard` (purpose-bound JWT and session checks). Login and refresh return the admin object, not JSON token fields; credentials are delivered through cookies. Preserve the admin origin/CSRF protections.

## Cross-module access

| Consumer | API |
|----------|-----|
| `UserAuthGuard`, `CartAccessGuard` | `OidcIdentityProvisionerService`, `JwtResourceGuard` |
| `AdminAuthGuard` | `AdminAuthService`, `AdminSessionService` |
| Auth → `UserModule` | `CreateUserCommand`, `UserQueryService` (via `UserModule` import) |
| `NotificationModule` | `UserQueryService` (buyer/owner email from `users.email`) |

## Repositories

| Repository | Location | Notes |
|------------|----------|-------|
| `UserIdentityRepository` | `repositories/user-identity.repository.ts` | Aponika `sub` → `users.id` |
| `SessionRepository` | `repositories/session.repository.ts` | Shared `sessions` table (admin); existing guard dependency is tracked boundary debt |
| `AdminSessionRepository` | `repositories/admin-session.repository.ts` | Admin session links |
| `AdminLocalAuthRepository` | `repositories/admin-local-auth.repository.ts` | Admin credentials |

## Admin registration (gatekeeper OTP)

Two-step flow. Current behavior is defined by the registration controller, service and rate-limit repository.

| Method | Path | Description |
|--------|------|-------------|
| `POST` | `v1/admin/auth/register/request-otp` | OTP to `ADMIN_REGISTRATION_OTP_EMAIL` (global 1/min) |
| `POST` | `v1/admin/auth/register` | Complete with OTP |

**Required env:** `ADMIN_REGISTRATION_OTP_EMAIL`

### Smoke test (local)

1. In a disposable development environment configure `ADMIN_REGISTRATION_OTP_EMAIL` and a real test SMTP inbox. `MAIL_PROVIDER=console` deliberately suppresses delivery and never prints the OTP.
2. `POST /api/v1/admin/auth/register/request-otp` with the registration payload; retrieve the OTP from the configured test inbox.
3. `POST /api/v1/admin/auth/register` with the OTP → `201`.
4. `POST /api/v1/admin/auth/login` with the new credentials; verify the admin response and HttpOnly token cookies. Automated CI authentication smoke uses isolated fixtures, not live mail.

## Future work

**BF-MIG-7:** Admin OIDC client (`byte-forge-admin`) — same IdP, separate cookie namespace from marketplace web.

## Authentication hardening

Admin JWTs use HS256, require UUID subject/session claims, role, expiry and explicit access/refresh purpose. Both access and refresh paths require the session owner to match the token subject and reject revoked, logged-out or expired sessions. Legacy purpose-less tokens remain accepted only when access and refresh signing keys differ; deployments using the same key must reauthenticate existing admins. New tokens are purpose-bound even if keys are mistakenly identical. Refresh tokens remain reusable until expiry or session revocation; rotation and reuse detection are not introduced in this phase.

OIDC requires signed tokens with issuer, audience, subject and expiry; login additionally matches the ID/access token subjects. Multiple ID-token audiences require the correct authorized party. Token endpoint responses are validated before cookies are written, including refreshed access-token verification. A refresh response that omits a replacement refresh token retains the existing token. Provider-side revocation and browser security configuration remain separate concerns.


### Online access-token revocation enforcement

Set `OIDC_REQUIRE_ONLINE_TOKEN_STATUS=true` after deploying Aponika Auth's `POST /api/v1/oauth/token/status` endpoint. Byte Forge first verifies the JWT locally, then sends it as a bearer credential to the configured internal issuer for status verification. Only 204 is accepted; 401 is unauthorized, and transport failures and all other statuses are unavailable (fail closed). No positive status is cached, including during login and refresh. Use TLS or a trusted private network. Existing access tokens issued without the issuer's new signed grant and generation claims need refreshing or replacement before enforcement. The default false is a rollout compatibility setting, not immediate revocation. Existing in-flight authorized requests cannot be retroactively cancelled.

### Issuer compatibility checks

The offline integration regression exercises the compiled consumer with real RS256-signed JWTs, a loopback JWKS endpoint, and the issuer's documented bearer status contract. A 204 permits access, 401 denies it, 429/503 fail closed, and redirects are rejected. Invalid signature, expired token and wrong audience must not reach the status endpoint. This fixture is not a live Aponika deployment test. The configured default resource must match the issuer's default resource, and public issuer identity is distinct from the internal HTTP transport address. The active federated logout implementation is the HTML form flow; the obsolete URL-only test helper was removed.
