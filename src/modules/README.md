# Domain modules (`src/modules/`)

Business domains live here as the modular monolith layout. Each folder is a NestJS business domain (e.g. `order/`, `shop/`, `catalog/`). Use controllers, application commands/queries, repositories, DTOs, and domain objects only where needed; do not create empty or ceremonial layers.

**Do not add features outside `src/modules/`** (shared infrastructure: `src/libs/`). See [active documentation](../../docs/README.md) and [historical migration record](../../docs/REFACTOR_COMPLETE.md).

Full architecture and layer rules: [architecture.md](../../docs/architecture.md).

**Imports:** use `@/modules/{domain}/...` for domain code and `@/libs/...` for shared infrastructure (resolved via `@/*` → `src/*` in `tsconfig.json`).

## Auth guards (NestJS wiring)

All guard modules under `src/libs/guards/**` are **`@Global()`** and registered **once** in `AppModule` only.

| Do | Don't |
|----|--------|
| Use `@UseGuards(AdminAuthGuard)` (etc.) on controllers | Import `*GuardModule` in feature modules (`ShopModule`, `MediaModule`, …) |
| Import domain modules you need (`ShopModule`, `MediaModule`) | Re-import guard modules to “make guards work” |

Re-importing a guard module that depends on `AuthModule` inside a deep import graph (`UserModule` → `OrderModule` → `ShopModule` → …) causes `UndefinedModuleException` (module at index N is `undefined`) because `AuthModule` is still resolving when Nest hits the cycle.

Keep the module graph acyclic. Platform now composes User and Order reads, so the former User ↔ Order dependency is not a pattern to copy. Do not use `forwardRef()` to mask avoidable cycles. Prefer narrow exported owner APIs, retain the same transaction for coupled writes, and add regression tests for behavioral changes.

Module `exports` arrays and runtime OpenAPI are authoritative; an exported legacy repository is not an invitation to add new foreign repository consumers. See [API conventions](../../docs/api-contract-conventions.md) and [testing](../../docs/testing-and-validation.md). Route examples in module READMEs may omit the global `/api/v1` prefix; health endpoints are version-neutral.
