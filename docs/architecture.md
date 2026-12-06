# Byte Forge Backend — Modular Monolith Architecture

> **Status:** Active architecture guidance. Structural migration completed on 2026-08-12; subsequent modernization and cleanup have refined the boundaries. See [documentation index](./README.md) and [backend cleanup evidence](./backend-cleanup-plan.md) for verified status and remaining debt.

> **Scope:** `byte-forge-backend` only.  
> **Goal:** One deployable NestJS app with strict domain boundaries, clear layers, and a path to microservice extraction later — **without changing existing API routes or reducing transactional correctness.**

Related docs:
- [Documentation index](./README.md) — active guides and archived migration records
- [Backend cleanup evidence](./backend-cleanup-plan.md) — subsequent ownership verification and remaining debt
- [Cross-Module Transactions](./cross-module-transactions.md) — ACID patterns, optional `tx`
- [Backend Playbook](./backend-playbook.md) — day-to-day endpoint workflow
- [API Contract Conventions](./api-contract-conventions.md) — DTOs, responses, errors

---

## 1. What we are building

This backend is a **modular monolith**:

| Property | Value |
|----------|-------|
| Deployable units | **One** (single NestJS process) |
| Database | **One** PostgreSQL database (for now) |
| Module boundaries | **Domain-owned** — repository/facade boundaries are the target; documented legacy schema imports remain |
| API surface | Existing versioned routes retained; see modernization verification for contract changes |
| Authentication | Users: Aponika OIDC; admins: local credentials, purpose-bound JWT cookies and session checks |

**Admin, buyer, seller, and public are audiences — not domains.**  
Do not create an `AdminModule`. Put `admin-*.controller.ts` inside the domain that owns the data (e.g. `admin-order.controller.ts` lives in `modules/order/`).

---

## 2. Illustrative folder structure

```
byte-forge-backend/src/
├── modules/                    # Business domains (target home for all features)
│   ├── order/
│   │   ├── order.module.ts
│   │   ├── controllers/
│   │   │   ├── admin-order.controller.ts
│   │   │   ├── buyer-order.controller.ts
│   │   │   └── seller-order.controller.ts
│   │   ├── application/
│   │   │   ├── commands/       # Mutations (place-order, cancel, ship, …)
│   │   │   └── queries/        # Read models / list DTOs
│   │   ├── domain/
│   │   │   ├── order.entity.ts
│   │   │   └── order-status.ts
│   │   ├── repositories/
│   │   │   └── order.repository.ts
│   │   ├── dto/
│   │   └── mappers/
│   ├── catalog/
│   ├── shop/
│   ├── inventory/
│   ├── cart/
│   ├── payment/
│   ├── auth/
│   ├── user/
│   ├── review/
│   ├── content/
│   ├── media/
│   ├── location/
│   ├── notification/
│   ├── platform/
│   ├── subscription/
│   └── search/
├── libs/                       # Infrastructure only (renamed from common/)
│   ├── guards/
│   ├── db/                     # Shared database types and helpers
│   ├── config/
│   ├── email/
│   ├── events/
│   └── …
├── _db/drizzle/                # Schema source + migrations (unchanged location)
│   ├── schema/
│   │   ├── order/              # Domain subfolder + barrel index.ts
│   │   ├── shop/
│   │   └── index.ts            # Re-exports all domains
│   └── migrations/
├── i18n/
├── app.module.ts
└── main.ts
```

### Legacy paths (removed)

| Legacy | Replacement |
|--------|-------------|
| `src/api/**` | `src/modules/{domain}/controllers/**` |
| `src/_repositories/**` | `src/modules/{domain}/repositories/**` |
| `src/common/**` (infra) | `src/libs/**` |
| `src/common/services/order/**` | `src/modules/order/application/**` |

The structural migration is complete. Do not reintroduce these legacy paths.

---

## 3. Domain modules

| Module | Owns (data + rules) | Example controllers |
|--------|---------------------|---------------------|
| **Auth** | User OIDC identity linking; admin local authentication, registration OTP and sessions | `UserAuthController`, `UserOidcController`, `AdminAuthController` |
| **User** | Profile, addresses and user read/write APIs | `UserProfileController`, `BuyerAddressesController` |
| **Shop** | Shop, verification, storefront, follow | `seller-shop`, `admin-shops`, `public-shops` |
| **Catalog** | Products, plants, variants, **taxonomy** | `seller-plants`, `public-plants`, `admin-categories` |
| **Inventory** | Stock, movements | `seller-inventory` |
| **Cart** | Cart, wishlist | `buyer-cart`, `buyer-wishlist` |
| **Order** | Checkout, orders, order groups, order shipping context | `buyer-checkout`, `buyer-orders`, `seller-orders`, `admin-orders` |
| **Payment** | Payment methods, payment records | `admin-payment-methods`, `public-payment-methods` |
| **Review** | Reviews, reports | `buyer-reviews`, `seller-reviews`, `admin-reviews`, `public-reviews` |
| **Content** | Shop articles, campaigns | `SellerArticlesController`, `AdminArticlesController`, `PublicShopArticlesController`, seller/admin/public campaigns |
| **Media** | Uploads | `MediaController`, `AdminMediaController` |
| **Location** | Divisions, districts | `PublicLocationController` |
| **Notification** | Email, domain events | (internal; no HTTP or event listeners only) |
| **Platform** | Liveness/readiness, languages, seller analytics and cross-domain admin user support | `HealthController`, `AdminLanguagesController`, `SellerAnalyticsController`, `AdminUsersController` |
| **Subscription** | Seller entitlement, plans, invoices, coupons | Seller and admin subscription APIs |
| **Search** | Marketplace search and suggestions | Public search API |

---

## 4. Layer responsibilities

Each layer answers one question:

| Layer | Question | May do | Must NOT do |
|-------|----------|--------|-------------|
| **Controller** | What HTTP request came in? | Parse DTOs, apply guards, call application service, return response | Business rules, DB queries, transactions |
| **Application** (commands/queries) | What should the use case do? | Orchestrate, enforce permissions, start transactions, compose DTOs | Raw SQL/Drizzle, HTTP details |
| **Domain** | What are the business rules? | Entities, status enums, invariants (`order.cancel()`) | HTTP, Drizzle, other modules' tables |
| **Repository** | How do I persist? | Drizzle queries, persistence mapping, accept caller `tx`, justified set-based read models | Business rules, unauthorized foreign-domain writes |

### Request flow

```
HTTP Request
  → Controller (guards, DTO)
  → Application Command or Query
  → Domain Entity (when rules exist)
  → Repository (Drizzle)
  → PostgreSQL
```

### Application layer split

```
application/
├── commands/     # Mutations: place-order, cancel-order, adjust-stock
└── queries/      # Reads: get-my-orders, list-admin-orders
```

- **Commands** may open transactions and call other modules' **command** services with `{ tx }`.
- **Queries** compose read models by calling own repository + other modules' **query** services (batch IDs, no N+1).

---

## 5. Domain entities

Drizzle schema rows are **not** domain entities. Keep them separate.

| Drizzle schema (`_db/drizzle/schema/`) | Domain entity (`modules/*/domain/`) |
|----------------------------------------|-------------------------------------|
| How data is stored | Business object with behavior |
| `OrderRow` from `$inferSelect` | `Order` class with `cancel()`, `canBeShipped()` |
| No business logic | State transitions and invariants |

Introduce behavioral domain objects only where they clarify actual invariants. Do not create entities, facades or duplicate mapping layers merely to satisfy a folder structure. Preserve existing behavior and transactional correctness.

Repository maps: `row → entity` on read, `entity → row` on save.

---

## 6. Schema ownership (Drizzle)

Schema files stay in `src/_db/drizzle/schema/{domain}/` with a barrel `index.ts`.  
The root `schema/index.ts` re-exports all domains for `drizzle.config.ts`.

### Rules

1. Prefer the owning module's repository for schema access; controllers and application services must not introduce raw persistence dependencies.
2. Use exported owner APIs for foreign writes and locks. A repository may use a documented set-based cross-domain read model when it preserves correctness and avoids unnecessary round trips or N+1 queries. Existing exceptions are debt to assess, not a blanket exemption.
3. Reorganizing schema **files** (move + re-export, no column changes) does **not** require a migration.
4. Migration generation/execution remains **user-owned** — agents update schema source only.
5. **ESLint** independently rejects legacy path imports and warns on schema imports outside `**/repositories/**` and `src/_db/**`. CI verifies both effective rule configurations. Existing warnings remain explicit architectural debt.

```typescript
// ✅ OK — inside modules/order/repositories/order.repository.ts
import { ordersTable } from '@/_db/drizzle/schema/order';

// ❌ FORBIDDEN — inside modules/catalog/application/queries/list-products.query.ts
import { ordersTable } from '@/_db/drizzle/schema/order';
```

---

## 6b. Canonical DB transaction types

Use these import paths for all **new** code:

| Type | Import |
|------|--------|
| `DrizzleTx` | `import type { DrizzleTx } from '@/libs/db/types'` |
| `DrizzleClient` | `import type { DrizzleClient } from '@/libs/db/types'` |
| `TLockTransaction` | `import type { TLockTransaction } from '@/libs/db/types'` |

`@/libs/db/types` re-exports from `@/_db/drizzle/types` — the Drizzle integration layer stays in `_db/`.

Use `TLockTransaction` from `@/libs/db/types` for optional transaction + row-lock options in repository methods.

---

## 7. Business persistence boundary

> **Application commands initiate transactions; repositories and repository-owned read helpers execute business queries.** Infrastructure probes such as `GET /health/ready` are an intentional exception. Existing direct business queries are tracked debt, not a pattern for new features.

| Layer | DB access |
|-------|-----------|
| Controller | ❌ Never |
| Application service | ❌ Never (`DrizzleService.client` forbidden) |
| Query service (application) | ❌ Never — calls repositories or exported query APIs |
| Repository or repository-owned read helper | ✅ Business persistence queries |

Move direct business persistence into an owner repository when it improves the boundary without changing behavior; do not add wrappers merely to conceal a dependency.

---

## 8. Cross-module communication

### Inside a module: joins are fine

`OrderRepository` may join `orders` + `order_items` — same ownership boundary.

### Across modules: call the owner's public API

```
OrderModule
  ├── OrderRepository          (private)
  ├── PlaceOrderCommand        (uses CartCommandService, InventoryCommandService with tx)
  └── ListAdminOrdersQuery     (uses UserQueryService, CatalogQueryService)
```

**Default boundary:** Do not import another module's private repository or domain entity. Use narrow owner APIs for writes and locking. Document any justified cross-domain read-model schema references; do not conceal coupling through type aliases.

### Public API pattern

Each module exports **query** and/or **command** services:

```typescript
// modules/catalog/catalog.module.ts
@Module({
  providers: [CatalogRepository, CatalogQueryService, CatalogCommandService],
  exports: [CatalogQueryService, CatalogCommandService], // public
  // CatalogRepository is NOT exported
})
export class CatalogModule {}
```

Other modules inject `CatalogQueryService`, not `CatalogRepository`.

For lists, batch IDs:

```typescript
const productIds = [...new Set(items.map((i) => i.productId))];
const products = await this.catalogQuery.getProductSummaries(productIds);
```

See [Cross-Module Transactions](./cross-module-transactions.md) for write paths.

---

## 9. Controllers and API routes

**Routes must not change** during refactor. When moving a controller, copy the exact `@Controller(...)` path.

Examples (unchanged):

| Controller file | Route prefix |
|-----------------|--------------|
| `buyer-checkout.controller.ts` | `user/buyer/checkout` |
| `seller-orders.controller.ts` | `user/seller/orders` |
| `admin-orders.controller.ts` | `admin/orders` |
| `public-shops.controller.ts` | `shops` |

Global prefix remains `api` + URI version `v1` (see `main.ts`).

---

## 10. Transactions (summary)

- **Application command** owns the transaction boundary for a use case.
- Pass optional `tx` into repositories and cross-module command services.
- Keep **single-DB ACID** for checkout, cancel, ship (inventory + order in one transaction).
- Do not open nested transactions — pass the same `tx` through.

Full detail: [cross-module-transactions.md](./cross-module-transactions.md).

---

## 11. `libs/` (infrastructure)

`src/libs/` holds **actor-agnostic infrastructure**:

- Guards, decorators, filters
- DrizzleModule, config, logger
- Email, cookie, hashing, cloudinary, response wrapper
- Event bus (not domain events owned by a module)

**Does not belong in libs/:** order transition logic, shop business rules, anything domain-specific.

---

## 12. Module wiring

```typescript
// app.module.ts (simplified target)
@Module({
  imports: [
    DrizzleModule,
    AuthModule,
    UserModule,
    ShopModule,
    CatalogModule,
    InventoryModule,
    CartModule,
    OrderModule,
    PaymentModule,
    // …
  ],
})
export class AppModule {}
```

Each domain module registers its own controllers. No `UserApiModule` / `AdminApiModule` aggregator required — optional thin `AppFeaturesModule` is fine.

---

## 13. Dependency direction

```
Controller → Application (command/query) → Domain → Repository → DB
```

Across modules (one direction only):

```
OrderModule → CatalogQueryService
OrderModule → InventoryCommandService
OrderModule → UserQueryService
```

Never `OrderModule ↔ CartModule` circular imports. Extract shared types to a small `modules/order/contracts/` or `libs/types/` if needed.

---

## 14. Events

Use domain events for **side effects** (email, analytics), not for synchronous data fetching.

```
OrderPlaced → NotificationModule listener
```

Emit **after** transaction commits when possible. Do not emit email or other external side effects inside the transaction. For atomic database work, call transaction-aware owner APIs directly.

---

## 15. Internationalization

Unchanged: message keys in `src/i18n/en/message.json` and `src/i18n/bn/message.json`.  
Controllers/application services reference keys — no hardcoded user-facing strings.

---

## 16. Testing during refactor

- Add focused regression tests for changed behavior, ownership boundaries and failure paths.
- Run the pinned compiler checks, lint, unit tests and HTTP contract checks; use full CI for database, integration and production-container verification.
- Follow [testing and validation](./testing-and-validation.md) for current commands and scope.

---

## 17. Anti-patterns (do not introduce)

| Anti-pattern | Why it's wrong |
|--------------|----------------|
| Fat controller with DB/business logic | Breaks layer boundaries |
| Service calling `DrizzleService.client` | Bypasses repository; blocks extraction |
| Cross-module schema import | Breaks ownership |
| Cross-module repository injection | Couples persistence internals |
| Unjustified cross-module SQL join | Hidden coupling or unnecessary complexity; keep efficient read models where justified |
| Repository with business rules | Rules belong in domain/application |
| Separate module per audience (`AdminOrderModule`) | Duplicates domain rules |

---

## 18. Path to microservices (future)

If `CatalogModule` becomes a service:

1. Replace `CatalogQueryService` implementation with HTTP/gRPC client.
2. Callers (`ListAdminOrdersQuery`) stay unchanged.
3. Move `schema/catalog/` + catalog DB with the service.

Good boundaries today = cheap extraction tomorrow.

---

## 19. Operational commands

```bash
pnpm start:dev
pnpm build
pnpm typecheck
pnpm exec tsc6 --noEmit
pnpm lint
pnpm test
pnpm test:e2e
```

---

## 20. The one-sentence rule

**Keep domain writes owned, controllers thin, application orchestration explicit and coupled writes in one ACID transaction. Prefer owner APIs; retain justified efficient read models without hiding dependency debt.**
