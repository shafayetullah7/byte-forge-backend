# Phase 8 — Modular monolith boundary cleanup

Base: 2ffed2f996e1d9c4ff01d45cdca8270ffccada1e. Phase 7 completed all 12 CI jobs in run 47518920417. Work on refactor/backend-architecture only. Lint baseline: 107 no-restricted-imports warnings in 89 files, zero errors. No schema or migration changes to database definitions, no API or behavior changes.

## Refactoring batches

1. Pure shared helpers: narrow input contracts to the fields actually consumed; extract session device-info validation to the shared contract used by both persistence and user-agent parser.
2. Auth/user/media and other type-only imports: explicit module-owned contracts, repository mapping/structural compatibility; no blanket row re-export to silence warnings.
3. Inventory/cart/catalog/shop and remaining actual DB access: move query implementations to owning repositories, expose application APIs, preserve batched reads and shared transaction/lock semantics. In particular variant-inventory-settings.loader currently calls db.client from libs; move into inventory ownership with callers updated. Audit direct client access even if current lint does not detect it.
4. Remaining cross-module read and write dependencies: identify foreign repository and schema access; keep read-model pagination/order/filter behavior and ACID. Do not split working efficient cross-domain read SQL into N+1 queries. Document narrowly justified reporting/read projection ownership where necessary.
5. Strengthen import enforcement: the existing two no-restricted-imports configurations override rather than merge their options. Retain legacy bans, enforce owner boundary, include relative paths and type imports, prevent controllers/application bypass. Turn architecture warnings into errors only after fixing violations; require zero lint warnings. Verify no new cycles and unnecessary module exports.

First batch: StockSnapshot contains only quantity, reservedQuantity, lowStockThreshold, trackInventory; tests use the actual computation contract, not synthetic database rows. Payment-method mapper consumes only logo.url. DeviceInfo Zod schema is extracted verbatim and re-exported by the existing session schema so custom JSON column serialization remains unchanged; user-agent parser uses the shared contract directly. No schema column, migration or runtime behavior changed. Four baseline warnings targeted. CI runs all existing verification, including migration generation drift. Do not mark batch green until CI confirms. Keep existing architecture rules in this commit.
