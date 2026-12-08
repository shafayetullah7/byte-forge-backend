# R1 — Byte Forge client compatibility

Status: implementation batch delivered to dev; release acceptance remains conditional. No production release, merge to main, provider credentials, or deployment changes were authorized or made.

## Verified evidence (2026-12-08)

| Component | Commit | Evidence |
| --- | --- | --- |
| Backend | `09c4289546d30b7195af6fd1789de7b942dc0e40` | [CI 48026343086](https://github.com/shafayetullah7/byte-forge-backend/actions/runs/48026343086), all 13 jobs passed. Real HTTP matrix: 94 documented admin operations tested for anonymous and CSRF-only denial and revoked-session denial. |
| Admin | `f0346e8f87935ad6bc3f80d2148cd92360b80860` | [CI 48027651054](https://github.com/shafayetullah7/byte-forge-admin/actions/runs/48027651054), regression tests, typecheck, production build and built-server authorization smoke passed. |
| Storefront address/auth corrections | `b31b272b4142760c11700d39d3babc2a731e522b` | [CI 48027356307](https://github.com/shafayetullah7/byte-forge-frontend/actions/runs/48027356307), typecheck, lint, tests and build passed. |
| Storefront checkout request correction | `82177e93ba3c0e90397313fda5c5419f147f55bc` | [CI 48027895323](https://github.com/shafayetullah7/byte-forge-frontend/actions/runs/48027895323), typecheck, lint and tests passed; build pending at inspection. |
| Storefront required-session document gate | `439f7de017d191696a44f68f097c3d3754eddcfb` | [CI 48028149905](https://github.com/shafayetullah7/byte-forge-frontend/actions/runs/48028149905), queued/running at inspection; includes new built-server anonymous address and checkout smoke. |

## Scope delivered

- Admin uses cookie-only auth response contracts, canonical CSRF forwarding, SSR-scoped refresh and browser cross-tab coordination. Session outages are not treated as invalid credentials. Existing JWT purpose, ownership and revocation enforcement remains intact.
- Admin required-session SSR gate and no-store response policy verified by real built-server fixture; concurrent identities, revoked sessions and service outages tested. Backend HTTP matrix exercises the documented admin surface.
- Admin taxonomy import, page metadata, pagination limits, reactive page resets, moderation lists, mutation revalidation, media upload lifecycle and subscription numeric constraints corrected.
- Storefront uses the canonical bf-xsrf-token cookie on refresh/bootstrap retries, forwards SSR cookie headers, checks response writability before refresh, preserves rotated refresh cookies, and avoids redirect-following API requests. Request coordination and response cookie extraction have automated tests.
- Storefront address book follows backend page metadata when the caller requests the complete list; explicit paginated callers retain their existing shape. Address filters and tab counts use the full list, and checkout selects from all shipping addresses. Regression covers 121 rows and malformed pagination.
- Checkout request shape and actual order-group response confirmed against the controller and command. Client checks the selected shipping address and payment method and prevents duplicate in-flight submissions; mocked request tests exercise the canonical CSRF header and response. Backend CI separately verifies checkout transaction, inventory and idempotency behavior. No live purchase was performed.
- Frontend route guard work is limited to authenticated layout and checkout documents; admin cache changes target actual query keys. No framework upgrades, Playwright addition or new feature scope.

## Remaining release acceptance

1. Confirm latest storefront and documentation commits pass CI; investigate any failure.
2. Browser walkthrough against an isolated test environment: OIDC login, expired access token, concurrent refresh, refresh cookie propagation on SSR, cross-tab logout, account switching, admin list/filter/navigation, address book with more than ten addresses, and complete COD checkout. Existing automated fixture/unit tests do not substitute for these.
3. Run live approved OIDC/Stripe/Cloudinary integration under R4. No claim of measured browser latency or request-count improvement.
4. R2 must reconcile historical OpenAPI differences, including the existing place-order Swagger DTO (historical detailed orders shape) versus the current command's compact orderGroupId/orderNumbers/orders response. The storefront runtime contract follows the actual command.

R1 cannot be signed off for production until the remaining acceptance checks pass. Do not repeat implementation phases merely because manual release evidence remains outstanding.
