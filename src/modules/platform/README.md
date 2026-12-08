# Platform module

Cross-cutting platform endpoints: health check, admin i18n languages, seller analytics overview, and cross-domain admin user support.

## HTTP

| Routes | Controller |
|--------|------------|
| `/health`, `/health/ready` (no `/api` prefix) | `HealthController` |
| `v1/admin/languages` | `AdminLanguagesController` |
| `v1/admin/users` and detail/orders | `AdminUsersController` |
| `v1/user/seller/analytics/overview` | `SellerAnalyticsController` |

## Seller analytics placement

Seller analytics lives in **Platform** (not Shop) because it aggregates read-only metrics across order, shop follow, and content modules via `SellerAnalyticsRepository`, `ShopFollowerCountQuery`, and `ContentQueryService`. Shop remains the owner of shop identity and verification; platform owns cross-domain reporting facades.

## Cross-module access

| Dependency | Used for |
|------------|----------|
| `ShopModule` | `ShopFollowerCountQuery` |
| `ContentModule` | `ContentQueryService` (campaign/article counts) |
| `DrizzleModule` | Order metrics + product enrichment for top sellers |

## Analytics semantics

The overview uses a single captured time for a rolling 30-day order-created-at window (inclusive bounds). Order count excludes cancelled orders; order revenue includes completed orders only. Top products include delivered and completed order items, grouped by stable product ID, sorted by units then product ID. Product revenue is item subtotal, not order total. Monetary sums are formatted in PostgreSQL as exact two-decimal strings. A current localized product name is preferred; the deterministic maximum historical name is the fallback. These definitions preserve the existing status and revenue policies. The seller shop comes from authentication, not a caller-supplied shop ID; product enrichment also scopes to that shop. Separate metric reads are not a point-in-time transaction snapshot.

Language creation uses the database primary key for concurrency-safe duplicate detection. An empty language PATCH is an idempotent read; unknown codes still return 404.

`GET /health` is lightweight liveness. `GET /health/ready` probes PostgreSQL with `SELECT 1` and returns 503 when the database is unavailable; it does not verify external providers. This is an intentional infrastructure probe.

Admin user support composes exported User and Order reads in Platform, rather than introducing a reverse User-to-Order dependency. All existing HTTP paths and guards are unchanged.
