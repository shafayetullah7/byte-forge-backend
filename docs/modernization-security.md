# Phase 10 — Security and reliability

> Historical modernization implementation record; consult [release readiness](release-readiness.md) for current outstanding risks and verification evidence.

## 10.1 Authentication and session security

See the Auth module README for admin JWT purpose, session binding, OIDC token validation and compatibility. Refresh rotation and provider interoperability remain outside the implemented scope.

## 10.2 Authorization and resource ownership

Email verification fails closed without an authenticated user. Seller shop context is accepted only when its owner matches the authenticated user, including at the parameter decorator. Shop lifecycle status is intentionally not globally restricted: pending sellers must retain access to verification and draft workflows. Individual operations retain their existing status policies.

Plant creation verifies owner and shop inside the transaction before entitlement, media or product work. The shop row lock serializes concurrent create-time draft-cap checks. Existing status-transition paths are not a universal draft-quota enforcement mechanism. Inventory movement queries constrain both the owning shop and requested variant and count the filtered set. Foreign or missing product/variant queries retain their existing empty-result behavior.

Regression coverage includes guard failure, mismatched shop ownership, and database inventory scoping. Existing commerce, address, review and media ownership tests remain in CI. This is a targeted hardening pass, not a complete authorization certification. Broader endpoint-level matrix and production testing remain for final security verification.

## 10.3 Input validation and injection prevention

The dual-form seller plant PATCH validates status-only and full payloads before executing commands, while preserving the explicit stock-field rejection. Full updates no longer apply a creation-only DRAFT default; omitted thumbnail and status retain existing values. Unknown fields are stripped by Zod. Duplicate existing variant IDs and oversized input fields are rejected. Pagination, article excerpts/bodies and campaign descriptions have explicit bounds. Shop social links accept only HTTP(S). These input bounds do not replace safe frontend rendering of article content; no HTML sanitizer is introduced.

Gemini image downloads are limited to the existing Cloudinary HTTPS delivery origin (`res.cloudinary.com`) with redirects disabled. Byte limits are enforced during streaming, not only after allocating the entire response. Deployments using custom media CDN domains would need an explicit trusted-origin configuration. No live provider requests were made. This is targeted validation hardening; a complete repository-wide SQL construction and frontend rendering audit is not claimed.

## 10.4 Browser and HTTP security

Cookie-authenticated resource mutations require the matching `bf-xsrf-token` cookie and `x-xsrf-token` header; explicit non-empty Bearer credentials remain supported without this additional check on resource routes. Cart guards retain their existing CSRF policy, and the federated logout form retains its form-token fallback. Admin mutations and refresh require the admin `xsrf-token` cookie and header; admin login/registration reject disallowed browser origins. Origin-less CLI traffic is permitted, but cross-site browser requests without Origin/Referer are rejected. Frontend clients must send the current CSRF header on cookie-authenticated mutations and admin refresh.

Production origins must use HTTPS. Production authentication cookies remain Secure and SameSite=None for the existing cross-origin frontend contract; development admin cookies use Lax without Secure on local HTTP. Shared cookie domains remain intentional for existing SSR and must only cover trusted subdomains. Invalid guest/CSRF cookie values are replaced; guest UUIDs are not signed. HTTP headers include nosniff, DENY framing, no-referrer, production HSTS and no-store on auth or credentialed responses. Global CSP is not applied because Swagger and the existing federated logout HTML need a separate policy; reverse proxy and browser end-to-end verification remain deployment tasks.

`TRUSTED_PROXIES` defaults to empty (direct socket only). Set it to explicit trusted proxy IPs or narrow CIDRs if the backend is behind a reverse proxy; do not include arbitrary clients. Ensure direct access to the upstream is restricted and the edge overwrites or safely appends forwarding headers. Otherwise IP-based controls see the direct proxy address. No new dependency is required. Existing CORS, header and guard tests run in CI; live browser verification remains pending.

## 10.5 Rate limiting and abuse prevention

Selected high-cost routes have fixed-window process-local throttles with per-IP and global limits; admin login and registration additionally have per-email limits. Admin login permits 5 attempts per normalized email per 15 minutes, OTP completion 5 per email per 5 minutes, and OTP request 3 per email per 5 minutes, plus the pre-existing database-wide 60-second send cooldown. Limits count requests, not only failures. Refresh, media upload and AI generation have route-specific limits. Counters expire and are bounded; excess requests return 429 with Retry-After. This deliberately avoids new infrastructure, but counters reset on restart and are not shared across replicas. Configure trusted proxies and edge rate limits; use distributed counters before multi-instance deployment. IP-wide limits can affect shared NAT clients.

OTP generation uses cryptographic randomness; cooldown serialization now covers the first request on an empty database and precedes password hashing. Pending registration is locked during completion and changed credentials are rejected. Unknown admin and wrong password responses both return 401 with a generic message (not a guarantee of timing indistinguishability). OTP completion limits are process-local, not a persistent per-challenge failure counter. Uploads retain file-size caps and now bound multipart fields, parts and files. AI daily reservations are database-atomic and do not increment on rejected requests. No global concurrent-upload or AI concurrency semaphore is introduced, and quotas count admitted requests, not only successful provider calls.

## 10.6 External integrations and failure handling

Stripe client requests use a 15-second timeout and at most one SDK network retry. Existing explicit idempotency keys for checkout attempts and plan synchronization remain unchanged. Committed webhook events are checked before provider context retrieval; the transaction-level unique insert remains authoritative for concurrent deliveries. Failed handlers propagate errors and roll back the event claim, allowing Stripe redelivery. The database test exercises rollback and concurrent event claims, not live Stripe delivery or every event ordering. Some provider reads still occur under shop/plan locks.

Cloudinary upload and deletion pass a 30-second SDK timeout and retain existing response validation, resource types and cleanup behavior. These are SDK network timeouts, not guaranteed wall-clock deadlines or cancellation of remote operations. No blanket retry is added to uploads, deletion or email because ambiguous outcomes could create duplicate side effects. Gemini already has an explicit timeout and no additional retries; SMTP retains connection/greeting/socket timeouts and recipient acceptance validation.

OIDC requests reject redirects, including token exchange and revocation. Revocation HTTP errors are logged without response bodies and logout continues. JWKS verification reuses the remote key-set resolver with a 30-second cooldown and bounded timeout; signature failures no longer force remote refreshes. Rotation should use a new key ID; same-ID key replacement may wait until cache expiry or explicit invalidation. Live provider interoperability, remote orphan reconciliation and durable email delivery remain unverified; no new queue or circuit breaker is introduced.

## 10.7 Sensitive information, secrets and logging

Admin login and refresh now return only `data.admin`; access and refresh tokens remain in HttpOnly cookies. This intentionally removes the former `data.tokens` JSON field; admin clients consuming that field must migrate to cookie-based authentication. At this modernization snapshot, console email mode logs only a suppression notice, never an OTP, recipient or body, and does not deliver mail. Confirm current provider behavior before relying on a console registration smoke test. Configure a real SMTP provider for registration. Database and unexpected error logs omit raw messages and stacks; provider diagnostics use fixed messages or allowlisted codes/status. Logging drops arbitrary object metadata, limits line length, and suppresses debug logs in production. Development response details are unchanged where possible. Production signing keys must differ, and invalid environment diagnostics list keys rather than values. Startup OIDC configuration logging is development-only.

This is not a comprehensive free-text redaction system, secret-history scan or proof of absence of sensitive data. Operators should review existing logs, rotate any previously exposed credentials, restrict log access and configure retention. CI uses fixtures only; no live credentials were accessed.

## 10.8 Final security verification

The full application smoke now replays migrations in disposable PostgreSQL and exercises actual admin authentication, cookie-only token delivery, access/refresh purpose separation, CSRF, session revocation and request throttling; it also checks anonymous access rejection across representative buyer, seller and admin endpoints. Existing unit and database tests cover ownership predicates, concurrent quota/cooldown claims, transaction rollback, input validation and integration failure behavior. The production dependency audit runs in CI with a high/critical advisory gate using the pinned pnpm and frozen lockfile. Registry or audit failures must be investigated, not treated as clean results.

### OWASP-oriented review and residual risks

- Access control and authentication: targeted guard, owner and session checks are implemented; complete authenticated buyer/seller endpoint matrix and live identity-provider interoperability still require testing.
- Injection and insecure design: typed database queries, validated inputs, bounded downloads and selected request budgets; frontend rendering/XSS, historical data and exhaustive SQL construction review are not certified.
- Cryptography and configuration: production distinct signing keys, secure cookies, explicit proxy trust and HTTPS origins; secret rotation, TLS termination, database transport and storage encryption require deployment verification.
- Supply chain: frozen dependency installation, compatibility and production advisory checks; source provenance, dev dependency advisories, image OS packages and historical Git secrets remain unverified.
- Integrity and failure handling: idempotent event claims and transaction regressions; live event ordering and remote reconciliation still require provider tests.
- Logging and monitoring: reduced sensitive diagnostics; centralized alerting, log retention and incident response remain operational responsibilities.

This is an implementation and regression milestone, not a penetration-test report or assurance of OWASP compliance. The admin response compatibility change and CSRF requirements must be tested with the actual frontend before release. No dependencies or schema migrations were added by Phase 10.
