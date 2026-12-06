# Phase 8 architecture review

The backend remains a single NestJS deployable with shared PostgreSQL transactions. No transport, distributed transactions or additional service is introduced.

## Module dependency changes

- Catalog imports Inventory; Inventory imports a narrow CatalogStockProjectionModule containing the existing projection command. Inventory continues passing the same transaction when updating variant stock.
- Platform composes User and Order read APIs for admin user support. The routes, guards and response shape are retained; User no longer imports Order.
- Redundant forwardRef imports in Auth, Order and OrderIntegrations are removed.

## Verification

Run `node scripts/verify-module-graph.mjs` after dependency installation. CI checks static local Nest module imports for cycles, including direct forwardRef and static factory references. This is not a complete TypeScript import graph or dynamic runtime provider graph. Full application HTTP smoke additionally verifies bootstrap, protected admin user routes and OpenAPI route registration. Database regression exercises existing inventory projection and commerce operations.

## Remaining architectural debt

Existing cross-domain read joins and repository exports have not been universally removed. Prefer exported command/query APIs for new write flows; explicit read-only joins in reporting/search remain intentional where they reduce query cost. Avoid relocating working code solely to satisfy folder conventions. Legacy architecture documents describe earlier migration targets and should not be treated as proof that every target is enforced. Further security, production performance and behavioral verification belong to later modernization phases.
