# Modernization release sign-off — pending (historical)

> Superseded as the current status register by [release readiness](release-readiness.md). The client findings and operation list below describe the earlier inspected commits; they have not been silently closed or reclassified. Use the latest CI artifact for the current operation list.

Reviewed 2026-12-06. Backend candidate before advisory-report change: [7b1ed35](https://github.com/shafayetullah7/byte-forge-backend/commit/7b1ed35169517067215c9e280ebd6f21d64d1670). This document is an evidence register, not deployment approval.

## Confirmed backend evidence

- [Run 47612602804](https://github.com/shafayetullah7/byte-forge-backend/actions/runs/47612602804): 12/13 jobs passed at review; container job was still running. Earlier full run 47611993716 passed all 13.
- 590 unit tests across 118 suites in the preceding verified run; five comparator regression tests passed.
- [Run 47612494153](https://github.com/shafayetullah7/byte-forge-backend/actions/runs/47612494153) verified the permanent historical OpenAPI checksum and independent legacy import rules. 108 schema-import warnings remain.
- No removed operations; one added readiness operation. 54 operations have structural differences: 30 request body, 24 parameter and 3 response differences (overlapping counts). The historical reference #/$defs/__schema0 is unresolved.
- The high/critical production dependency audit gate passed, but one low and two moderate advisories remain. The earlier log only contains severity counts. CI now preserves a full JSON report, stderr and audit exit code, while keeping the original high/critical gate. The new report completed successfully in [run 47612751617](https://github.com/shafayetullah7/byte-forge-backend/actions/runs/47612751617); see dependency review below. No advisory has been accepted or suppressed.

## Production dependency review

| Severity | Installed package and path | Fixed version | Assessment |
| --- | --- | --- | --- |
| Moderate | esbuild 0.18.20 via drizzle-kit > @esbuild-kit/esm-loader > @esbuild-kit/core-utils | >=0.25.0 | [GHSA-67mh-4wv8-2f99](https://github.com/advisories/GHSA-67mh-4wv8-2f99): development server exposure. The production API runs Nest, not the esbuild dev server. Verify tooling usage before treating this as non-exploitable. |
| Low | esbuild 0.27.7 via drizzle-kit > tsx | >=0.28.1 | [GHSA-g7r4-m6w7-qqqr](https://github.com/advisories/GHSA-g7r4-m6w7-qqqr): Windows development server file read. The production image is Alpine Linux. Keep Windows development exposure in scope. |
| Moderate | moment 2.30.1 via winston-daily-rotate-file > file-stream-rotator | >=2.31.0 | [GHSA-4p3w-j4w9-5jqw](https://github.com/advisories/GHSA-4p3w-j4w9-5jqw): crafted non-string locale path traversal. Runtime reachability has not been established; inspect locale handling and test logging before accepting or patching. |

Prefer upstream compatible releases or narrowly scoped overrides supported by lockfile and runtime verification. Keep the migration CLI operational; do not simply move or remove drizzle-kit from production dependencies without changing and testing the production migration procedure. No blanket dependency overrides or audit suppressions.

## Concrete cross-repository compatibility blockers

Reviewed storefront main [926ec38](https://github.com/shafayetullah7/byte-forge-frontend/commit/926ec384af7009bc0130e5f4343f627482cc1eec), dev [6191dde](https://github.com/shafayetullah7/byte-forge-frontend/commit/6191dde0b61d438618b45a7482822cda6d7d878d), admin main [b775913](https://github.com/shafayetullah7/byte-forge-admin/commit/b7759135a49cf96053f1c37383c15b3c2113fa44) and dev [9b69bd2](https://github.com/shafayetullah7/byte-forge-admin/commit/9b69bd2f45e00a90b379a5e3d4c1f0901be8bafb). Static inspection only; no browser/provider tests or edits to either client.

| Priority | Finding | Required client fix and acceptance |
| --- | --- | --- |
| Block | Admin `src/lib/api/api-client.ts` in main and dev uses a direct silent-refresh fetch without X-XSRF-TOKEN or SSR Cookie forwarding. Backend refresh requires matching admin CSRF cookie/header; token cookies rotate on successful refresh. The refresh promise/counter are module-global, including SSR. | Send correct CSRF header and credentials; forward SSR cookies, propagate refresh Set-Cookie headers and isolate refresh coordination per request/session. Test expiration, concurrent requests, SSR cookie propagation, invalid token and terminal failure. Never remove backend guard to accommodate client. |
| Block | Storefront main `src/lib/api/api-client.ts` only reads legacy userXsrfToken/xsrf-token, not bf-xsrf-token. Dev reads bf-xsrf-token first, but SSR bootstrap/refresh retry writes only the legacy cookie name into forwarded cookie headers. | Align the canonical cookie name throughout browser and SSR retry, propagate rotated cookies and exercise both paths with cart and authenticated mutations. |
| Block | Storefront main/dev `src/lib/api/endpoints/buyer/address.api.ts` unwraps data and returns an array, without metadata or following pages. Backend default page size is 10 (maximum 100). Dev addresses route computes totals from the returned array. | Implement actual paging or an explicitly bounded all-page loader for selectors; verify more than 10 addresses, type filtering, default selection, totals and empty results. Remove the address payload debug log from the client. |
| Review | Admin main/dev `src/lib/api/types.ts` still declares tokens in LoginResponse, while backend login and refresh return only admin and deliver credentials through HttpOnly cookies. | Align type contract and confirm login/refresh callers do not require JSON token fields. Do not restore token exposure. |
| Review | Remaining validation/pagination/response differences (listed below). | Review actual client payloads and error handling, including boundary cases. The structural comparator does not classify all changes as breaking or nonbreaking. |

## Operation-level review register

Source: runtime contract comparison in run 47612494153. No individual operation is marked compatible merely because the route exists.

| Operation | Changed OpenAPI fields | Status |
| --- | --- | --- |
| `POST /api/v1/admin/auth/register/request-otp` | requestBody | Pending client/schema review |
| `POST /api/v1/admin/auth/register` | requestBody | Pending client/schema review |
| `POST /api/v1/admin/auth/login` | requestBody | Pending client/schema review |
| `POST /api/v1/user/buyer/addresses` | requestBody | Pending client/schema review |
| `GET /api/v1/user/buyer/addresses` | parameters, responses | Pending client/schema review |
| `PATCH /api/v1/user/buyer/addresses/{id}` | requestBody | Pending client/schema review |
| `GET /api/v1/admin/users` | parameters | Pending client/schema review |
| `GET /api/v1/user/buyer/orders` | parameters | Pending client/schema review |
| `GET /api/v1/user/seller/orders` | parameters | Pending client/schema review |
| `GET /api/v1/admin/orders` | parameters | Pending client/schema review |
| `POST /api/v1/user/buyer/reviews` | requestBody | Pending client/schema review |
| `POST /api/v1/user/seller/reviews/{reviewId}/report` | requestBody | Pending client/schema review |
| `GET /api/v1/shops/{slug}/reviews` | parameters | Pending client/schema review |
| `GET /api/v1/shops` | parameters | Pending client/schema review |
| `GET /api/v1/shops/{slug}/products` | parameters | Pending client/schema review |
| `PUT /api/v1/user/seller/shops/my-shop` | requestBody | Pending client/schema review |
| `PATCH /api/v1/user/seller/shops/my-shop/address` | requestBody | Pending client/schema review |
| `PUT /api/v1/user/seller/storefront/profile` | requestBody | Pending client/schema review |
| `PUT /api/v1/user/seller/shipping-rates/my-shop` | requestBody | Pending client/schema review |
| `GET /api/v1/admin/shops` | parameters | Pending client/schema review |
| `POST /api/v1/admin/subscription/plans` | requestBody | Pending client/schema review |
| `PATCH /api/v1/admin/subscription/plans/{id}` | requestBody | Pending client/schema review |
| `POST /api/v1/admin/subscription/coupons` | requestBody | Pending client/schema review |
| `PATCH /api/v1/admin/subscription/coupons/{id}` | requestBody | Pending client/schema review |
| `POST /api/v1/admin/shops/{shopId}/subscription/extend` | requestBody | Pending client/schema review |
| `GET /api/v1/user/seller/subscription/invoices` | parameters | Pending client/schema review |
| `POST /api/v1/admin/payment-methods` | requestBody | Pending client/schema review |
| `PATCH /api/v1/admin/payment-methods/{id}` | requestBody | Pending client/schema review |
| `GET /api/v1/user/seller/products/{id}/inventory/movements` | parameters | Pending client/schema review |
| `POST /api/v1/user/seller/products/{id}/inventory/restock` | requestBody | Pending client/schema review |
| `POST /api/v1/user/seller/products/{id}/inventory/damaged` | requestBody | Pending client/schema review |
| `POST /api/v1/admin/categories` | requestBody | Pending client/schema review |
| `GET /api/v1/admin/categories` | parameters | Pending client/schema review |
| `POST /api/v1/admin/categories/bulk-import` | requestBody | Pending client/schema review |
| `PATCH /api/v1/admin/categories/{id}` | requestBody | Pending client/schema review |
| `POST /api/v1/admin/categories/{category_id}/translations` | requestBody | Pending client/schema review |
| `GET /api/v1/admin/tags` | parameters | Pending client/schema review |
| `GET /api/v1/admin/tag-groups` | parameters | Pending client/schema review |
| `POST /api/v1/admin/tag-groups/bulk-import` | requestBody | Pending client/schema review |
| `GET /api/v1/admin/tag-groups/{groupId}/tags` | parameters | Pending client/schema review |
| `GET /api/v1/plants` | parameters | Pending client/schema review |
| `GET /api/v1/user/seller/products` | parameters, responses | Pending client/schema review |
| `GET /api/v1/user/seller/plants` | parameters, responses | Pending client/schema review |
| `POST /api/v1/user/seller/plants` | requestBody | Pending client/schema review |
| `GET /api/v1/admin/products` | parameters | Pending client/schema review |
| `GET /api/v1/user/seller/articles` | parameters | Pending client/schema review |
| `POST /api/v1/user/seller/articles` | requestBody | Pending client/schema review |
| `PATCH /api/v1/user/seller/articles/{id}` | requestBody | Pending client/schema review |
| `GET /api/v1/admin/articles` | parameters | Pending client/schema review |
| `GET /api/v1/user/seller/campaigns` | parameters | Pending client/schema review |
| `POST /api/v1/user/seller/campaigns` | requestBody | Pending client/schema review |
| `PATCH /api/v1/user/seller/campaigns/{id}` | requestBody | Pending client/schema review |
| `GET /api/v1/admin/campaigns` | parameters | Pending client/schema review |
| `GET /api/v1/search/suggest` | parameters | Pending client/schema review |

## Release decision

Not yet approved for production. Resolve the concrete client blockers on dedicated branches, run coordinated browser/SSR regression, review full advisory details, and complete CI on final backend HEAD. The existing 108 architecture warnings should be addressed incrementally, not suppressed. The database backup/restore rehearsal and live configuration/integration checks remain operator tasks. The backend modernization itself introduces no new migrations versus dev; a release from main must account for eight inherited forward migrations. Confirm merge target before merging. Do not deploy, merge or delete branches as part of this report.
