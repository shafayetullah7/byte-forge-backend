# Backend cleanup plan and baseline

The cleanup branch starts from modernization commit 414cf06c53c688a2252985380679e052b2fa98b6. All 13 jobs passed in [baseline CI run 47612831191](https://github.com/shafayetullah7/byte-forge-backend/actions/runs/47612831191). Keep the modernization branch and main/dev unchanged.

## Phase 0 — Establish a baseline and inventory

Use the existing TypeScript 6 compiler API and tracked files to generate a read-only candidate report:

```sh
pnpm install --frozen-lockfile
node scripts/capture-cleanup-inventory.mjs > /tmp/cleanup-inventory.json
```

CI retains this alongside the modernization inventory. It records static module references, source files with no static importers or test-only importers, named exports with no external identifier occurrence, direct dependency import/tooling evidence, unresolved/nonliteral imports and large implementations. These are heuristics, not proof of dead code. Validate removals against runtime entrypoints, Nest injection, barrel exports, migration tooling, build assets, tests and documentation.

Baseline: 590 passing unit tests across 118 suites, 233 OpenAPI operations (232 historical plus readiness), no removed historical operations, 108 schema-import warnings and three known transitive advisories. Migration history is identical to dev. Preserve verification gates, business behavior and migration files.

## Planned phases

| Phase | Scope |
| --- | --- |
| 1 | Confirm and remove obsolete files, genuinely unused dependencies and dead code; regenerate lockfile using pinned pnpm and verify CI. |
| 2 | Consolidate typed configuration and bootstrap; preserve environment precedence, validation and runtime behavior. |
| 3 | Consolidate DTO aliases, response schemas and Swagger metadata; explicitly review wire-contract changes. |
| 4 | Share duplicated catalog validation and persistence logic without changing transactions or errors. |
| 5 | Refine oversized commands/repositories at cohesive responsibility boundaries. |
| 6 | Reduce domain boundary violations with tested ownership changes, not lint suppression. |
| 7 | Simplify Docker and developer commands; keep migration and seed workflows operational. |
| 8 | Consolidate CI setup and caching; retain verification coverage. |
| 9 | Consolidate documentation, archive obsolete plans and update coding rules. |
| 10 | Final regression and cumulative review; no automatic merge or deployment. |

## Initial candidates

- Generated fruit-demo GraphQL schema at `@/graphql/schema.gql`.
- Historical `API_DOCUMENTATION.md` and `api-documentation.json` contradict current OIDC/versioned API; retain runtime OpenAPI and immutable historical baseline.
- `winston-daily-rotate-file` appears unused by the console-only logger; confirm all usage before removal.
- Overlapping configuration wrappers, redundant dotenv initialization, stale Swagger descriptions and duplicated developer shell commands.
- Catalog commands duplicate category, tag and media validation; error payloads differ and must not be silently unified.
- Client compatibility blockers remain tracked in modernization-release-signoff.md; this cleanup is backend-only.

No removal or dependency change is justified by the inventory alone. Review candidates in Phase 1 before changing behavior.

## Phase 1 — Dead code and dependencies

Phase 0 inventory ran successfully in CI run 47614485878: 20 source files without static importers, 246 possible unused exports, 22 possible unused direct dependencies. Static source findings were reviewed: 16 unused barrel files and four obsolete implementations were removed alongside the generated fruit demo GraphQL schema. The compiled-dist references from runtime verification scripts are now mapped back to tracked TypeScript source; run 47614594726 reported zero unresolved local imports and zero nonliteral dynamic imports. Removing unused barrels exposed three additional unreferenced files: the obsolete EmailOptions/EmailResponse interfaces and ReviewDomainError. Remove these leaf files while retaining current email and review contracts.

The 252 export-name candidates are not 252 dead implementations: local-only exports, exported DTO schema helpers, and names used through generated metadata or other representations need individual evidence. Do not bulk-delete declarations or strip exports to optimize a heuristic count. Retain framework peers (including reflect-metadata and rxjs), ambient @types packages, and tooling dependencies unless their removal is separately tested. The temporary dependency-candidate workflow mentions the six proposed removals, so the inventory's tooling-text heuristic now excludes them from its candidate list even before the manifest changes. Dependency application requires the candidate CI to succeed and the exact regenerated lockfile to be verified.

### Phase 1 dependency removal and regression evidence

- [Run 47614693606](https://github.com/shafayetullah7/byte-forge-backend/actions/runs/47614693606) passed all 13 normal CI jobs after removal of 24 obsolete files. The corrected inventory reported zero unreferenced source files, zero test-only importers, zero unresolved local imports and zero nonliteral imports. This is a static inventory, not a proof of reachability.
- [Candidate run 47614594876](https://github.com/shafayetullah7/byte-forge-backend/actions/runs/47614594876) passed source-reference checks, lockfile regeneration, frozen installation, peer compatibility, both compiler checks, lint, 118 unit suites (590 tests), build and 3 isolated HTTP tests.
- Remove five runtime direct declarations (winston-daily-rotate-file, @nestjs/passport, passport, passport-local, @nestjs/mapped-types) and one development declaration (@types/passport-local). The mapped-types package can remain transitively for Swagger. Keep required framework peers and ambient type dependencies.
- The manifest and lockfile committed in 0a586aa match the exact candidate Git blob hashes, respectively 8c8c553e3b7951c21fb54d1accc5d98a63da52a3 and 98c1de1abc3d9a500a7bc44a1298292c8b91dc85. Remove the temporary workflow; no write token or automated push was used.
- Candidate production audit reduced from three advisories to two: the moment advisory GHSA-4p3w-j4w9-5jqw disappeared; esbuild GHSA-67mh-4wv8-2f99 (moderate) and GHSA-g7r4-m6w7-qqqr (low) remain via Drizzle Kit. No audit suppression or forced version override. Keep the explicit migration tool working; handle these two advisories separately.
- The last pre-dependency inventory listed 249 possible unused export names. Do not equate these with unused code. Review export-level findings within the relevant domain, configuration and DTO phases; no bulk removal. Additional dev-tool candidates require dedicated verification during tooling cleanup.
- Final CI on the new combined head is required before considering Phase 1 verified. No existing migration, API behavior or client repository was changed.

## Phase 2.1 — Consolidate application configuration access

Replace the duplicate AppEnvService/AppEnvModule with AppConfigService across bootstrap, email provider selection and SMTP settings, notification links and exception masking. Use AppConfigService for database pool settings and password hashing instead of direct ConfigService injection. Keep existing DB SSL string interpretation, pool sizing, hashing checks, optional credentials and environment schema intact. Add infrastructure getter regression tests. Do not alter the standalone migration/seed environment loaders, runtime environment-file precedence or Swagger API metadata in this step. Further Phase 2 work will verify loader precedence and consolidate bootstrap. CI on the new head is required.

Phase 2.1 follow-up: CI run 47615152683 exposed three missed consumers of the removed configuration wrapper (notification and subscription modules, Stripe subscription provider). Migrate all three and update the offline Stripe contract fixture. No suppression of compilation or lint failures. Verify the corrected head before declaring the phase green.

### Phase 2.2 — Single application environment loader

Remove the import-time dotenv preload and duplicate ConfigModule load factory. Nest ConfigModule now loads the mode-specific environment file followed by the fallback file, respects existing process variables, expands file variables and performs one sanitized Zod validation. Mode selection uses the initial NODE_ENV (development filename fallback if absent); a file cannot redirect selection to another mode file. This makes expansion predictable instead of pre-populating raw values ahead of Nest. Environment schema, defaults and standalone migration/seed loaders are unchanged. Real ConfigModule tests cover process/file precedence, missing mode file, interpolation, default filename selection, typed defaults and sanitized failures. Full CI must verify both this change and the Phase 2.1 correction.

### Phase 2.3 — Simplify startup and Swagger configuration

Move Swagger setup out of main.ts, remove stale feature/rate-limit/authentication claims and unverified support/license URLs, and use a same-origin root server because generated paths already include /api/v1. Preserve the existing JWT-auth scheme identifier and route decorators; endpoint-specific authentication metadata is a Phase 3 concern. Keep /swagger and /swagger-json, middleware order, versioning, raw body handling and shutdown behavior unchanged. Application request logging and the Winston logger now consume AppConfigService rather than reading NODE_ENV directly. Add real HTTP smoke assertions for server URL and existing bearer scheme. No migrations or runtime dependencies changed. Full CI required.

## Phase 3.1 — Canonical response envelope and pagination

Move the shared optional warnings schema into BaseResponseSchema, derive the HTTP pagination metadata type from its Zod schema, and reuse the success-envelope construction for paginated responses. Preserve strict top-level schemas, existing warning and error shapes, data, timestamps and the HTTP meta fields (page, limit, total, pages). Internal PaginatedResult deliberately retains totalPages, hasNext and hasPrevious; these fields are not leaked to the HTTP envelope. Regression tests verify both representations and warnings on all three variants. Fix the preceding Phase 2 Prettier finding in configuration.ts. OpenAPI decorator and DTO cleanup follows separately. Combined CI verification required.

### Phase 3.2 — Align shared OpenAPI error decorators

The generated OpenAPI artifact from run 47616809436 contains obsolete flat errorCode examples, including free-form descriptions masquerading as error codes. Generate the documented error schema from ErrorResponseSchema using Zod's OpenAPI 3.0 JSON-schema target; use canonical nested examples with a stable timestamp, known enum values or status defaults, and retain unrecognized explanatory text as details rather than an invented error code. Preserve all runtime exception filtering, response payloads, statuses and endpoint decorators. Extend the real HTTP smoke test to validate generated error examples and required fields. Pagination component identities and endpoint-specific authentication annotations remain unchanged in this step. Fix the two Swagger Prettier findings from run 47616809436 (12 other jobs passed). Full CI required; generated documentation changes are intentional and should be reviewed in the contract report.

### Phase 3.3 — Native pagination documentation and targeted DTO cleanup

Derive the shared ApiPaginatedResponse envelope directly from PaginatedSuccessResponseSchema, supplying a concrete array item model reference for each endpoint. Preserve the required wire fields and optional warnings; the existing Swagger DTO classes are retained for any other consumers pending reference review. Full application HTTP regression explicitly checks buyer addresses, seller products and seller plants, including item references and required pagination metadata. Reuse the shared UUID schema for catalog create/update, retain the existing compatibility export, and simplify equivalent output type aliases without changing validation, coercion, defaults or issue messages. Fix the two Phase 3.2 lint errors without disabling rules. Endpoint-specific authentication metadata and remaining DTO references require a separate review. No migration changes.

### Phase 3.4 — Authentication documentation and orphan DTO removal

The inventory from run 47617290269 confirms swagger-response.dto.ts has no static importers and zero unresolved imports. Delete the obsolete file after pagination documentation moved to the canonical Zod schema. Add admin cookie security schemes (access or refresh) and document the explicit refresh endpoint's CSRF header. Apply to admin auth and shop methods first, then all class-level AdminAuthGuard controllers. Preserve guards and runtime routes. Fix the Phase 3.3 formatting error. Further user, public and guest authentication documentation requires separate review. Combined CI required.

### Phase 3.5 — User, seller, guest and public authentication documentation

Use bearer or bfAccessToken cookie alternatives for OIDC-protected operations. Document bfRefreshToken for explicit refresh; CSRF header/body requirements differ between OIDC access-cookie guards and cart/session guards. Document guest cart access, including automatic issuance of a guest cookie, without requiring an existing authenticated session. Checkout price breakdown requires an owned shipping address and a user cart; order placement explicitly rejects guests. Retain authenticated user security for both, and document their additional cart CSRF requirement. Correct the cart merge description to reflect the actual facade's resolved cart context. Add missing authentication documentation to guarded reviews and OIDC check; remove false mandatory authentication from 20 public operations across nine unguarded controllers. HTTP smoke assertions cover representative public, guest, checkout, seller, review and OIDC routes. All changes are documentation-only; no guard, request handling, response payload or migration change. Complete combined CI before treating Phase 3 as verified.

## Phase 4.1 — Shared plant input validation

Extract category/tag validation, media ID collection, duplicate detection and media existence/ownership checks from create/update commands into one catalog-local helper. Retain current repository dependencies, lock flags (category false; tags true), transaction objects, check ordering and concurrent category/tag calls. Creation includes field-level validation details for missing tags/media and duplicate media; update retains its previous omission of those details. Keep persistence, media usage counters, slug/SKU handling and publish logic in their respective commands. No database, guard or API contract changes. Correct the preceding checkout documentation syntax and import formatting in separate commit 3c4e885. Combined CI required.

### Phase 4.2 — Shared catalog write payloads

Extract identical pure mappings for product translations, English plant details, Bengali detail translations, care instructions, variant attributes/titles, thumbnail and ordered variant media. Keep actual SQL inserts, deletes, updates, ordering, inventory initialization and transaction boundaries in the existing commands. Preserve null vs undefined and trimmed title semantics, translation locale ordering and media display order. Add regression coverage separately; full combined CI required.

Phase 4.2 follow-up: run 47619790450 passed both compilers, build, unit tests, database and offline integration checks. Full HTTP smoke passed direct contract assertions but historical comparison detected missing POST /api/v1/user/auth/oidc/logout. Restore the @Post decorator accidentally removed by Phase 3.5 and explicitly assert the route exists and rejects missing CSRF credentials. Fix the three reported formatting errors; do not change the historical baseline or suppress lint. Combined CI required.

### Phase 4.3 — Shared inventory movement execution

Consolidate identical ownership lookup, tracking validation, stock update/movement insertion/projection synchronization and response mapping across adjustment, restock and damaged-stock services. Preserve existing pre-transaction ownership lookup, advisory-lock acquisition, per-operation validation order, movement type, reference fields, logging and return values. Keep the operation-specific quantity and reserved-stock rules distinct; do not combine the services behind a generic mode switch. Fix Phase 4.2's incomplete attribute test fixture reported by both compilers in run 47619954595. Order cancellation and subscription coupon configuration already share core helpers; further review cart stock and availability rules separately. Combined CI required.

### Phase 4.4 — Shared cart eligibility and stock checks

Use one purchase-eligibility decision (inactive variant before unavailable product) and one stock-shortage decision across single-item assertions, bulk updates, local cart merges and cart validation. Preserve each caller's existing error messages, error codes, optional details and result shape. Preserve missing-variant handling and per-item savepoints, quantity-zero deletion, aggregate quantity checks, raw available stock (including zero/negative values), and untracked inventory behavior. Do not change automatic guest-cart ownership transfer or checkout/order stock reservation rules. Combined CI required.

### Phase 4.5 — Shared order and subscription policies

Reuse the seller-owned order lookup, write lock and optimistic timestamp validation in cancellation, shipping and status updates. Keep entitlement checks in their original positions; cancellation does not gain a new entitlement gate. Preserve domain transitions, payment/inventory changes, event dispatch after commit and separate return shapes. Existing cancellation persistence and grant calculation helpers already consolidate their respective policies. Avoid a generalized transaction runner. Combined CI required.

Subscription follow-up: centralize exact coupon normalization for creation, updates, lookups and persistence, while retaining normalization at the repository boundary for callers outside HTTP. Share the existing shop-existence query between manual extension and admin detail; retain its original timing and error. No changes to Stripe reconciliation, coupon redemption limits or billing grant semantics. Targeted tests and combined CI required.

Phase 4.5 regression coverage: verify seller-order lock and version checks, shop existence and coupon normalization. Run 47620220574 passed unit tests, both compilers, build, integration and full HTTP smoke; one Prettier error in the cart regression test is corrected, while database/container jobs were cancelled by subsequent pushes. Final verification still required before closing Phase 4.

## Phase 5.1 — Order repository read-model separation

Move the nine buyer/seller/admin read-model entry points and their private statistics/filter helpers into OrderReadQueries. The query method bodies are copied verbatim; preserve relation graphs, locale filtering, sorting and pagination, SQL expressions, null handling and optional transaction executor. Keep OrderRepository's existing public signatures, Nest provider and single DrizzleService constructor; it delegates through one internal read component without extra DI registrations or consumer changes. Transactional aggregate lookups, order numbering, writes and checkout-specific access remain in OrderRepository. Existing historical contract and database regressions remain unchanged. Combined CI required.

Phase 5.1 follow-up: add repository-facing read regression tests for transaction forwarding, client-based detail reads and null results. The Phase 4.5 CI run 47620387745 passed both compilers, unit tests, build, database, HTTP and integration checks; two formatting errors in the shop-existence test are corrected. Container check was still running at inspection. New extraction requires its own CI verification.

### Phase 5.2 — Review repository read-model separation

Extract review list/detail queries and rating aggregates into ReviewReadQueries, with the original query bodies preserved verbatim. The existing ReviewRepository remains the sole injected provider and retains its public signatures, verified-purchase creation, buyer eligibility, ownership lookups, moderation, report locking and writes. Public product review filtering remains in the repository wrapper and preserves approved/non-removed overrides. No schema, lock, visibility, rating distribution or pagination changes. Fix Phase 5.1 lint findings from run 47620534804 (12/13 jobs passed, two lint errors). Combined CI required.

Review read regression tests cover pagination metadata, relation loading, enforced public visibility and missing admin details. Existing rating summary tests continue to exercise the repository interface. No additional provider registration or database migration is required.

### Phase 5.3 — Plant command persistence separation

Extract ten creation SQL functions and six update SQL functions into command-local persistence modules. All extracted bodies preserve the original SQL operations and transaction arguments. Creation retains shop/entitlement gates, draft cap, slug resolution, media/category/tag counters, inventory seeding and publish readiness. Update retains locking, SKU validation, variant lifecycle decisions, new-variant inventory seeding and usage counters. No new Nest providers or independent transactions. Keep persistence modules adjacent to the commands for now; schema ownership and repository boundaries are reviewed in Phase 6. Fix three unsafe mock-call access lint findings from run 47620956184 using an unknown[][] cast before indexing. Combined CI required.

Plant persistence regression tests cover translation insert/replace ordering, unchanged and changed thumbnail handling, and omitted care guides. Previous review CI run 47620956184 passed unit tests, database, build, both compilers, integration and HTTP regression; its three lint findings were addressed in the extraction commit. Container checks were still running at inspection. New combined CI required.

### Phase 5.4 — Public plant listing responsibility separation

Separate the existing SQL eligibility/filter builder, count/page retrieval and batched relation loading into public-plant-list.read.ts; move API field mapping to public-plant-list.mapper.ts. Keep the injected query class and its execute signature, logger, empty-page behavior, pagination utility and exported PublicPlantListItem type compatible. Preserve the existing SQL expressions, sorting, search matching, tag conjunction, stock filter, entitlement evaluation and locale fallbacks. No optimization or behavioral change to filtering. Keep read helpers adjacent to query until Phase 6 boundary review. Fix the preceding Prettier issue in plant-update.persistence.ts from run 47621159294. Combined CI required.

### Phase 5.5 — Seller shop profile controller cleanup

Keep route/guard/Swagger declarations and HTTP response construction in SellerShopProfileController. Move the four required-result workflows (status, localized detail, verification read and verification update) into SellerShopProfileService. Preserve existing nullable query/command contracts for internal callers, English-only error localization for status and verification reads, requested locale for details and document updates, and the post-commit timing of missing verification checks. Do not split controllers or wrap commands that already have no application logic in the controller. Register the service in ShopModule only. Correct the Phase 5.4 test fixture stock status to its actual lowercase enum and the four reported formatting errors from run 47621342991. Combined CI required.

Add seller profile service tests for successful forwarding, all four missing-result localization policies, and propagation of command errors. The controller retains all original route and guard declarations. Combined CI still pending before closing Phase 5.

### Phase 5.6 — Combined regression verification

Run 47621564687 on 8f40f94 confirmed both compilers, build, peer compatibility, baseline inventory, dependency audit, isolated HTTP and offline integration checks. Its lint job reported three test-only issues in seller-shop-profile.service.spec.ts (one formatting rule and two unnecessary assertions); correct those without changing production code or disabling lint. The previous public-list test compilation failure was corrected in Phase 5.5. Do not treat Phase 5 as signed off until a single combined run on the corrected head completes all 13 jobs. Historical API baseline and migrations remain unchanged.

## Phase 6.1 — Boundary inventory and remediation plan

Baseline run [47621677321](https://github.com/shafayetullah7/byte-forge-backend/actions/runs/47621677321) reports 109 schema-import warnings (import declarations, not individual symbols) and one remaining test-only formatting error. Both compilers, unit tests, build, database, HTTP and integration checks passed; container verification was running at inspection. Correct that formatting error in this commit.

| Area | Schema warnings |
| --- | ---: |
| Shop | 23 |
| Catalog | 21 |
| Subscription | 15 |
| Auth | 9 |
| Order | 9 |
| Shared libs | 9 |
| Cart | 6 |
| User | 5 |
| Inventory | 4 |
| Media | 2 |
| Review | 2 |
| Search | 2 |
| Content | 1 |
| Payment | 1 |
| Total | 109 |

The existing lint rule detects direct schema imports outside repository/database folders, but cannot establish ownership or detect foreign repository imports. Extend the existing read-only cleanup inventory with symbol-level schema and foreign repository records using the TypeScript compiler API, including resolved declaration paths through barrels, type-only and test classifications, and explicit unknown ownership candidates. Do not change ESLint severity or add exceptions. The inventory is diagnostic, not an enforcement gate or proof of ownership compliance; verify its first artifact before relying on counts. Schema directory ownership follows architecture.md (products/taxonomy → catalog; shipping → order; admin/auth/session → auth; i18n → platform; user → user). Review ownership ambiguities individually.

Remediation sequence:

- 6.2 Catalog: relocate Phase 5 persistence/read SQL to repositories; move remaining raw own-table queries, preserve transaction sequencing, and review foreign table access (order item existence, shop/media read joins) rather than hiding it by moving files.
- 6.3 Order/inventory: distinguish order-owned persistence and foreign location/shop queries, catalog projections and inventory ownership lookups. Keep locking, write ordering and ACID transactions. Remove persistence row types from mapper contracts where practical.
- 6.4 Shop/subscription: migrate direct application-layer queries and entitlement SQL construction to owners; preserve shop/Stripe reconciliation locks, pagination and visibility predicates.
- 6.5 Remaining modules/shared libs: inspect auth/user/cart/media/content/review/search/payment, type-only imports and foreign repository injection. Use narrow owner contracts, not indiscriminate re-exports or type aliases that conceal runtime dependency.
- 6.6 Verify: compare actual inventory and lint counts, inspect residual cross-domain joins and module graph; document explicit unresolved debt. Do not turn warnings into errors until ownership rules and compatibility are verified.

Treat same-owner runtime queries, foreign runtime dependencies, persistence type coupling and test fixtures separately. Do not replace efficient set-based reads with N+1 calls or introduce circular dependencies. Retain existing SQL semantics, migrations and API contracts throughout. Combined CI required.

### Phase 6.2a — Catalog persistence placement

The first ownership inventory artifact (run 47621953222, artifact 15975459089) reports 143 own-schema symbols outside repositories, 123 foreign-schema symbols and 194 own-repository schema symbols across the backend. These are symbol counts, not lint warning counts. Catalog has five foreign repository symbol imports (all MediaRepository). Relocate the previously extracted plant write functions, their database payload mappers, variant insert ordering helper and their tests, plus public plant list SQL, into catalog repositories. Update consumers and keep functions and query bodies unchanged. Preserve public read model's existing shop/media joins and entitlement SQL; these remain explicitly tracked cross-domain dependencies, not resolved ownership violations. No provider or transaction changes. Continue with remaining command/query direct SQL and taxonomy type coupling in the next catalog batch.

Phase 6.2a continued: move draft-count and slug queries, owned plant lookup/archive/status writes, variant stock projection and publish-readiness reads into plant-record.persistence.ts. Retain the existing command constructors, transaction and validation timing, row predicates, returning projections and error handling. Keep actual SKU/variant lifecycle and taxonomy changes for subsequent work. No cross-domain ownership is claimed resolved by this batch.

### Phase 6.2b — Plant update persistence

Move owned product locks, reads and updates, variant insertion/deactivation/deletion, tag association changes and slug/SKU conflict lookups into existing catalog persistence modules. Preserve validation and inventory seeding order, tag/media counters, UUID classification and transaction arguments. The existing order-item reference check remains a separately tracked foreign-schema dependency until order ownership is reviewed; do not hide it inside a catalog repository. No new provider, migration, or API changes.

Phase 6.2b continued: move seller detail, seller list count/filter/page reads, public detail and SEO lookup into catalog repository functions. Reuse the identical batched category/tag relation loader already extracted for the public listing. Preserve seller-specific tag-any semantics and existing public detail visibility checks. The public detail shop lookup remains a foreign-schema dependency for the shop ownership pass; existing relation joins remain tracked. No provider or response changes. Prior run 47622171382 passed 12 jobs including lint, unit, database and HTTP regression; infrastructure was in progress at inspection. New combined CI required.

### Phase 6.2c — Taxonomy and catalog/media ownership

Remove five direct taxonomy schema type imports from category and tag-group commands. Use inferred create/update payloads and narrow structural input types for incrementally assembled payloads; database operations already live in repositories. Introduce MediaReferenceService in MediaModule, exposing existence, ownership, reference counting and a narrow user-media lookup. Migrate catalog create/update, shared input validation and AI thumbnail query plus its test to this service. Preserve original repository operations and caller transactions, validation sequence, reference counts and AI error precedence. Do not remove the legacy MediaRepository export while other modules still depend on it. Add transaction forwarding and projection regression tests. Correct the six Prettier findings in run 47622372882. Cross-domain set-based joins, order-item reference checks and shop reads remain explicit follow-up debt. Combined CI required.

### Phase 6.3a — Inventory ownership and read persistence

Extend the existing narrow CatalogStockProjectionModule with CatalogInventoryQuery and catalog-owned product/variant repository reads. This avoids an InventoryModule → CatalogModule cycle. Seller inventory ownership checks and product inventory lookups now use this public API. Move inventory record batch reads and movement pagination to inventory repositories, preserving count, date filters, sorting and empty-result behavior. Retain the existing set-based inventory/variant join as explicitly tracked foreign-schema read-model debt. No changes to advisory locks, transaction boundaries, movement creation or stock projection writes. Reuse existing owned-variant regression coverage through the new query service. The catalog-to-order item reference check requires a separate narrow module to avoid the existing OrderModule → CatalogModule dependency; address separately. Combined CI required.

Phase 6.3a follow-up: correct the extracted optional variant predicate to use its explicit variantId parameter. Replace the stock utility and projection service's full inventory persistence type with the four fields actually required by stock calculations. The calculations, untracked stock cap and raw-vs-clamped quantity semantics remain unchanged. Existing stock utility tests remain compatible with full inventory rows. Combined CI required.

### Phase 6.3b — Order reference ownership and mapper contracts

Move catalog's order-item existence decision into an order-owned transaction-required query and narrow module, avoiding CatalogModule ↔ OrderModule circular imports. Keep the exact count predicate and variant deactivate/delete policy. Reduce order mapper dependencies on schema row types: infer translations and item types, use minimal shipment/history inputs, narrow payment logo input. Review status row type and broader repository read-model coupling remain tracked; no claim that cross-domain read joins are resolved. Add order-reference regression coverage. Run 47622748865 exposed a manual GetStockMovementsService constructor missing CatalogInventoryQuery in verify-commerce-runtime.mjs; supply that dependency and correct its three Prettier findings without weakening CI. Combined regression required.

### Phase 6.4a — Shop list and statistics persistence

Separate public shop pagination/search and batched metric SQL into public-shop-list.read.ts and public-shop-metrics.read.ts; move admin shop statistics into shop-stats.read.ts. Keep public query constructors and response mapping, page-local sorting, search alias workaround, entitlement conditions, count timing, and single-shop metrics unchanged. The cross-domain metric aggregation remains explicit read-model debt (orders, catalog and reviews), not a resolved ownership violation. Correct prior CI's nullable shippingMethod type regression and buyer list formatting error from run 47622915346. Combined CI required before sign-off. Continue shop write contracts, public detail lookup and subscription ownership in subsequent batches.

Phase 6.4a continued: remove direct schema type dependencies from seller application, address updates, translation updates and verification document update payloads using inferred inputs or explicit structural fields. Preserve the original null/undefined handling and transaction order. Simplify the identical newest/default ordering branches without changing the page-local sort behavior. Add metric read tests for empty pages and missing single-shop aggregates. Shop verification/detail read queries and foreign media access remain for the next batch.

### Phase 6.4b — Shop verification, administration and media ownership

Extract pending verification pagination, verification detail/history retrieval, admin shop detail and admin shop list filtering/count SQL to shop repositories. Keep all relation selections, filter predicates and pagination metadata intact. Migrate registration, branding updates, verification document submission and seller verification reads to MediaReferenceService. Its batch projection preserves caller transaction and lock settings, owner validation before existence validation, original length/set existence semantics (including duplicate requested IDs), and reference-count operations. Narrow the verification mapper input to fields actually mapped. Remove following-list schema translation type dependency. Fix the prior apply-as-seller formatting error (run 47623149405). Shipping rates and remaining cross-domain read models are separate follow-up work. Combined CI required.

Phase 6.4b continued: seller shipping-rate reads now call the location-owned directory query and shop-owned shipping-rate repository, preserving district order, localized fallbacks and default zero rates. LocationModule exports only the new read service. Existing bulk write district validation remains a foreign-schema dependency inside ShopShippingRatesRepository; preserve its transaction and tests for the later location ownership pass. Add regression coverage for locked media batch references (including duplicate requested IDs) and shipping response mapping. Combined CI required.

### Phase 6.4c — Subscription entitlement and external lookup ownership

Extract the public entitlement SQL predicate to subscription repositories while preserving the IN subquery, strict expiry comparison, current-time evaluation and share-lock behavior. Replace direct shop and user schema lookups in admin extension/detail and Stripe checkout with narrow owner application functions backed by owner repository functions. These stateless functions accept the existing executor to preserve constructor contracts and avoid ShopModule ↔ SubscriptionModule cycles; no new DI provider or cross-module repository injection. Narrow entitlement and local-grant inputs to the actual fields consumed. Existing Stripe webhook persistence, locks, duplicate detection, checkout intent/idempotency and reconciliation logic remain untouched. Fix six preceding Prettier findings from run 47623380456; unit tests, both compilers, build and HTTP smoke passed before those fixes. Combined CI required.

Phase 6.4c continued: narrow the admin/seller subscription, invoice, plan and coupon mapper input contracts to their actual response fields plus date inputs; explicitly retain nullable prior Stripe price IDs. Checkout command derives plan and invoice types from its repository return contracts instead of importing schema definitions. Add tests for nullable previous prices, exact expiration and invoice serialization. Stripe provider and webhook reconciliation algorithms remain unchanged; remaining infrastructure type coupling is tracked for the final boundary review. Combined CI required.

### Phase 6.5a — User and identity persistence

Remove direct user address schema imports from create/update/default/delete commands. Keep exact owner-scoped delete predicate in the repository and preserve the existing SQL predicate test, owner serialization and transaction order. Move address district/division reads to a location-owned query, retaining parallel lookups and validation precedence. Move OIDC email verification timestamp and email synchronization writes to user-owned command functions backed by user persistence; retain caller executor, identity linking savepoint, uniqueness recovery and verified-token checks. No constructor changes or authentication policy changes. Correct three lint findings from run 47623630565 (12/13 checks passed, including database and container regression). Continue admin auth persistence in the next batch.

Phase 6.5a continued: isolate admin registration username lookup, admin and local-auth insertion, credential reads and admin-session linking/retrieval in admin-auth.persistence.ts. Preserve original predicates, returned projections, explicit execute calls, transaction arguments, duplicate errors and seven-day session expiration. Narrow JWT signing inputs to IDs only; no change to claims, keys, token purposes or verification. Existing registration and session tests continue to exercise the same executor mocks. DeviceInfo schema-derived type remains tracked for a later shared-contract pass. Combined CI required.

Phase 6.5a CI follow-up: use the canonical DrizzleTx type for the two admin write services, matching DrizzleService.transaction and the extracted persistence contracts. Retain the caller-supplied executor and all SQL, credentials and session behavior. Format the admin-session join to satisfy Prettier. Run 47628508521 reported four TS2345 errors and one formatting error; combined CI must verify the correction before further boundary work.

### Phase 6.5b — Cart and shared stock contracts

Narrow cart stock validation to the three fields actually read, and cart response mapping to the existing InventoryStockSnapshot plus variant ID for batch indexing. Make ownership assertions generic over user/guest ownership fields without losing the caller's row type; keep the exact predicate and error. Infer wishlist translations from the repository result. Replace schema-dependent stock and ownership test fixtures, and cover negative raw availability versus clamped projection. No SQL, locking, cart transfer, pricing or API response changes. Cart command facade input and cross-domain repository reads remain tracked separately. Prior run 47629161397 passed 12 of 13 jobs at inspection, with container verification in progress; combined CI required.

### Phase 6.5c — Media reads, content entitlement and response contracts

Move user media listing and filtered/locked reads to media-owned repository functions; preserve joins, selected columns, empty ID handling, predicates, lock ordering, caller executor and service constructors. Infer upload payloads and the admin upload result from existing repository contracts without changing upload compensation. Build campaign feed entitlement SQL beside its repository read while retaining the subscription facade, time value and exact shop column. Infer review translations and narrow payment response mapping to the fields serialized. Add media empty-ID and transaction/lock regressions and strengthen the campaign time forwarding assertion. Retain campaign cross-domain joins and existing media transaction compatibility typing as explicit follow-up debt. Fix the stock-test Prettier error in run 47629344110; both compilers, tests, build and HTTP smoke passed before this fix. Combined CI required.

### Phase 6.5d — Search persistence and shared device contract

Move search suggestion candidate construction and global ranking SQL into a search read repository while preserving one combined query, literal wildcard escaping, localization, entitlement visibility, ordering and limit. Keep the application service response mapping and constructor. Extract the existing device-info Zod schema and inferred type into a shared contract; persistence continues validating JSON in both directions and keeps the legacy exports for compatibility. Update device parsing and session input imports and remove the duplicate cart context barrel export. Full authentication principal row contracts remain intentionally unchanged pending a consumer audit; do not disguise them with type aliases. Combined CI required.

Phase 6.5d CI follow-up: correct three unsafe-any lint findings in the previous media and campaign tests (run 47629532694). Use typed entitlement mock arguments and match the exact locked media table. The preceding run passed both compilers and build at inspection; combined CI remains required.

### Phase 6.5e — Public shop products and Stripe plan contracts

Move public shop lookup, product count/page reads and batched approved-review aggregation into the shop read repository. Keep inactive-shop errors, entitlement-before-product-query ordering, page-local rating/popularity sorting, exact visibility predicates, base variant join, pagination and response mapping. Infer seller application response from its command. Narrow Stripe price validation and product creation inputs to the fields consumed; retain BDT conversion, interval matching, product identity, idempotency and archive-after-commit behavior. Correct the five lint findings from run 47629661217 (all other 12 jobs passed). Cross-domain shop read-model joins and full localized shop row contracts remain explicit audit items. Combined CI required.

### Phase 6.6 — Architecture verification and bounded residual debt

Verified source snapshot: ee4e6bf659c9e6fd5f3e016833f04cc4df95cf21, [CI run 47630125740](https://github.com/shafayetullah7/byte-forge-backend/actions/runs/47630125740), [inventory artifact 15978859701](https://github.com/shafayetullah7/byte-forge-backend/actions/runs/47630125740/artifacts/15978859701). The actual cleanup-inventory JSON was inspected, not inferred from lint counts.

| Measurement | Phase 6.1 inventory | Verified snapshot |
| --- | ---: | ---: |
| Own-schema symbols outside repositories | 143 | 11 |
| Foreign-schema symbols | 123 | 88 |
| Own-repository schema symbols | 194 | 274 |

Original cleanup baseline: 108 restricted schema-import warnings; snapshot: 14 (87% reduction). Symbol counts and lint declaration counts are different measurements. The remaining 11 own-schema symbols outside repositories are type-only (3 in tests). Of the 88 foreign-schema symbols, 60 are runtime and 28 type-only; these include deliberate set-based cross-domain read models and ownership-map mismatches. In particular the content campaign/article tables are in the shop schema folder, and the user address and identity declaration ownership requires explicit review. Do not move tables or hide imports simply to improve metrics.

Static Nest graph verified 37 modules, no cycles. No unresolved local imports, nonliteral imports, or unreferenced source-file candidates. There are 247 export-name candidates, which do not establish dead code. Unit tests: 667 passed across 137 suites (baseline 590 across 118). Both compilers, application build, HTTP checks, database runtime/migration, offline integration, production audit, peer checks and inventory passed at inspection. Container verification was still in progress. Lint failed on three formatting findings in the campaign test.

Residual cross-module repository imports (eight symbols at the snapshot):

- Runtime: admin auth guard → SessionRepository; content media, payment logo and shop profile update → MediaRepository; seller analytics → ShopFollowRepository.
- Type-only: shared review image mapper → ReviewImageWithMedia; order summary loader and admin order mapper → UserSummary.

Remaining work, prioritized by behavior and coupling rather than raw counts:

1. Route the direct catalog detail shop query and shared inventory settings SQL through the owning read boundaries; maintain current queries and executor semantics.
2. Replace the remaining foreign runtime repository dependencies with narrow owner APIs where doing so improves ownership, preserving lock order, media ownership/validation precedence, guards and analytics aggregation.
3. Review cart facade insert contracts, full authenticated principal and shop mapper row contracts with their consumers; do not replace real persistence coupling with cosmetic aliases or change serialized response fields.
4. Retain efficient cross-domain read models where justified (search, public catalog/shop, commerce review/analytics); distinguish those from foreign write and locking dependencies. Keep all caller-managed ACID transactions. No blanket import suppression or new distributed architecture.

This verification batch fixes the three campaign-test formatting findings, moves the shop profile update to the already existing MediaReferenceService (same operations and transaction), narrows the buyer order review input to id/status, and removes unnecessary schema casts from partial admin token fixtures. The inventory above is the pre-change evidence; re-run the combined checks and inventory on the new head before Phase 6 sign-off. Architectural debt remains tracked; no claim of strict isolation, no automatic merge or deployment.

### Phase 7.1 — Consolidate Compose database and log commands

Replace three duplicated inline Bash database wrappers with one dependency-free Node command helper. Preserve active-marker precedence, explicit production overrides, environment files, interactive Docker exec and exit status. Apply the same selection to docker:logs (previously relied on ambient Compose defaults); explicit production logs still select production. Reject empty/unsupported marker values rather than guessing, and preserve non-ENOENT read errors. Existing up/build/down/purge scripts, Compose manifests, Dockerfile, migration and seed implementations are unchanged. Add five Node tests for selection and invocation construction and run them in the existing inventory job. No actual database mutation, production operation or deployment is performed by the tests. Previous run 47630330451 passed 12 checks including lint at inspection, container verification pending. Combined CI required.

### Phase 7.2 — Consolidate lifecycle commands and guard destructive resets

Move all existing up/build/down/purge package scripts to the same explicit Compose helper, retaining foreground development, test exit behavior, detached production, production override and build cache flags. Reject lifecycle commands for a different marked environment; clear the marker only after successful matching shutdown and retain it on failed/interrupted startup. Restrict purge to development, require a development marker and explicit CONFIRM_DEVELOPMENT_PURGE=1. The marker is advisory local state, not proof of container identity, and raw Docker commands can bypass it. Build behavior and Compose project/volume names remain unchanged. Add four Node test cases for all lifecycle flags, mode conflicts, purge confirmation and marker cleanup; CI already runs this test file. Prior run 47630517709 passed all 13 checks. No Docker lifecycle command or database mutation was executed. Combined CI required.

Phase 7.2 purge safety follow-up: because the shared Compose manifest declares all three environment volumes, do not use down -v. Resolve and validate the actual development database mount via Compose config JSON; refuse external, missing or aliased test/production volumes, run down without volume deletion, then remove only the verified development volume. Keep the marker if removal fails. Anonymous node_modules volumes are intentionally not purged by this command. Add a fifth lifecycle regression test and correct the prior test's expected purge rejection message. No real containers or volumes accessed.

### Phase 7.3 — Docker image and production configuration review

Reuse the full dependency stage for development and builder; production still installs only production dependencies independently and runs non-root. Exclude CI, IDE and temporary directories from the Docker build context. Preserve the pinned Node/pnpm versions, Compose project/volume names, network, ports, health checks, migration files and runtime image layout. Expand infrastructure CI to validate the compiled schema can load, migration assets and seed entrypoint exist, dev-only Nest CLI is absent, production config retains isolation/non-root/init/capability and readiness settings, and report actual production image bytes from the running image. No size reduction is claimed until measured.

During review, the legacy admin seed was found to log DB credentials and default admin password and permit a predictable administrator in production. Remove these logs and explicitly block the master and standalone admin seed in production before database mutations; retain development/test behavior. The production provisioning workflow is a separate blocker, not an automatic migration or seed. Add a production seed rejection check inside the disposable image CI. Production migration behavior is unchanged. Previous run 47630911843 still running at inspection. No real Docker or production operations performed. Combined CI required.

### Phase 7.4 — Developer workflow verification

Add four subprocess-level CLI tests using an isolated temporary directory and fake Docker binary: failed startup/exit propagation, shutdown marker retention/cleanup, targeted purge and failed removal, and production seed rejection before Docker. No Docker daemon or database is contacted. Remove the unnecessary development-only tsconfig-paths preload from the compiled seed command; the Nest build rewrites local aliases. Exercise the actual pnpm db:seed entrypoint inside the production image and require the explicit rejection reason. Correct documentation about checkout-wide marker versus independently named Compose projects, foreground dev migration workflow and the legacy docker:test command (not an automated test suite). The lack of a test environment template and separate production provisioning remain tracked rather than inventing new environment values or altering the legacy test lifecycle. Prior run 47631057845 still in progress at inspection. Combined CI and image-size evidence required for sign-off.

### Phase 8.1 — Shared CI toolchain setup

Consolidate the seven repeated workflow setup blocks into a checkout-local composite action (12 host-based matrix/job invocations). Preserve pinned Node/pnpm, frozen install and matrix compiler checks; apply exact version and manifest integrity checks consistently to the five previously abbreviated jobs. All 13 named jobs, triggers, permissions, artifacts, database services and runtime checks remain unchanged. No dependency cache or job topology change yet; measure before optimizing. Run 47631158072 exposed three subprocess fixture failures because the fake Docker executable forwarded --env-file to Node's CLI parser. Use a shell shim and explicit Node option terminator before the fixture script path, preserving Docker arguments and keeping all assertions. Production helper behavior unchanged. Combined CI required.

### Phase 8.2 — Measured dependency-cache pilot

Baseline run [47631273353](https://github.com/shafayetullah7/byte-forge-backend/actions/runs/47631273353) verified all 14 Compose tests. Six uncached pnpm frozen-install durations from its job logs were 3.4, 2.8, 2.7, 3.6, 3.0 and 3.0 seconds; all reported 914 packages, 100% downloaded. Because this is already fast, do not enable an unmeasured cache on all 12 host jobs. Pilot exact-key pnpm store caching only on Baseline inventory (restore and single writer on non-PR events) and Build (restore only); other jobs provide uncached controls. Cache action v5.1.0 is pinned to its verified Git commit. Key includes runner OS/architecture and hashes of Node pin, package manifest, lockfile, workspace policy and setup action; no partial restore, no node_modules or build output, no PR cache writes. All jobs still perform frozen installs, manifest checks and existing verification gates. Log exact cache hit and store size, compare action restore/save overhead and install duration on a later unchanged-key run, retain or remove the pilot based on evidence. Initial cold run cannot prove warm-cache savings. Docker build caching is separate; no workflow topology or permission changes.

### Phase 8.3 — Remove redundant same-job compilation

Remove the second pnpm build in the database regression job. The preceding baseline step builds the application from the same checkout; the database runtime script and its commerce, search and platform helpers consume compiled modules and modify the disposable database, not the compiled source tree. Assert dist/main.js exists before the second migration replay. Preserve the first build, both migration replays on the original database, fresh-database migration and fixture execution, schema dump comparisons, historical migration hashes, schema-generation drift check and clean-tree checks. Each independent job still builds its own code where necessary; sharing a build artifact would serialize currently parallel jobs and add transfer overhead and is not justified without measured evidence. Prior database run 47631273353 passed with two builds; the second invocation began at 09:06:39 UTC and the entire following replay step ended around 09:06:58 UTC, so that interval is not an isolated build-time measurement. Cache pilot 47631400876 was still in progress at inspection; a warm-cache result and container verification remain pending. All 13 CI jobs retained. No deployment or live database operations performed.

### Phase 8.4 — Workflow security, diagnostics and cache decision

Pin checkout v7.0.1, setup-node v7.1.0 and upload-artifact v7.0.2 to their verified release commit SHAs (no version upgrade). Retain readable tag comments. Remove the unnecessary actions: read override from full HTTP smoke; historical contract data is checked out locally and artifact uploads use the runner's artifact service. Global contents: read, checkout persist-credentials: false, job timeouts and all 13 jobs remain. Preserve the actual OpenAPI artifact even when an earlier comparison or smoke step fails, unless the run is cancelled; missing expected output remains an error, not a suppressed failure. Future action updates should resolve and review the release commit before changing pins.

Close the pnpm cache pilot based on actual job logs. Cold run 47631400876: inventory install 3.1s, build install 2.1s, 387 MiB store, cache save approximately 3.5s. Warm run 47631486861: inventory and build exact hits, 914 packages reused, compressed cache 94,143,320 bytes (~90 MiB). Inventory hit-to-restore ~1.9s plus 2.2s install; build hit-to-restore ~3.6s plus 1.8s install. Both exceed the six-job uncached baseline average of 3.1s even before other cache steps. Remove the pilot restore/save logic and inputs instead of increasing complexity or runner time. No cache deletion from GitHub is needed; existing cache expires normally. Preserve frozen install and manifest integrity verification everywhere. The prior run's inventory and build passed, while database and container verification were still in progress. Rapid branch pushes cancelled several prior container runs; final combined green run must finish without being superseded.

### Phase 9.1 — Establish canonical documentation and archive structural migration records

Add docs/README.md as the active navigation index. Preserve the four August structural migration records in place with explicit archival notices rather than deleting/moving referenced evidence. Update active architecture to distinguish ownership goals from justified set-based read models and actual residual debt, discourage ceremonial entities, and require regression tests. Correct actor/domain guidance, pinned compiler commands, transaction scope and Compose test instructions. Retain historical release compatibility and verification registers for later refresh. No runtime changes. Combined CI on the preceding workflow commit passed 12 jobs; container verification was still in progress at initial review. Final sign-off requires a completed run.

### Phase 9.2 — Module-level documentation and coding conventions

Reviewed all 16 domain README files plus the shared library and module index. Updated the module index and nine domain READMEs against actual Nest exports, controller declarations, ownership services and prior cleanup evidence. Clarify acyclic module wiring, admin refresh and cookie contract, Platform admin-user/readiness ownership, User and Payment exports, MediaReferenceService and remaining repository coupling, current catalog/shop persistence, and justified review read models. Remove obsolete staged migration terminology from Order and avoid claiming unchanged historical response shapes. No source, dependency, migration or workflow changes. Unchanged module documents retained where no concrete inconsistency was established. Historical feature-plan references and remaining route-level details are not a complete API audit; runtime OpenAPI is authoritative. Prior Phase 8 run 47631618048 passed all 13 checks; current documentation run 47631900036 passed 12 at initial inspection with container pending.

### Phase 9.3 — Consolidate current release readiness and technical debt

Create docs/release-readiness.md as the prioritized current register, link from documentation index and label earlier modernization reports historical without deleting operation-level and client evidence. Verify CI runs, 667 unit tests, 12 warnings, 37 acyclic Nest modules, two remaining esbuild advisories, 207938768-byte production image, and current OpenAPI counts directly from job logs. The current comparator reports 225 structural differences (not confirmed breaking changes); replace stale current-status counts while preserving earlier observations. Client refs were not re-inspected and live provider/production work remains outside scope. No runtime changes or automatic risk acceptance. Run 47631900036 passed all 13 jobs; run 47632094485 had 12 passed and container pending at inspection.

### Phase 9.4 — Final documentation consistency review

Correct active authentication and platform ownership descriptions, clarify illustrative architecture and transaction snippets, explicitly lock the example row and preserve caller executor usage, document the readiness probe exception, and link the current release checklist from the root README. Verify ConsoleProvider suppresses email without revealing OTPs or bodies; correct conflicting module smoke and notification instructions. Remove the broken subscription execution-plan link and the unverified historical OTP plan reference, using current source and release evidence instead. Record current OpenAPI structural difference categories (overlapping counts). No implementation or schema changes. Active canonical links reviewed; this is not a complete historical link crawl or browser acceptance. No source changes or new documentation tooling. Combined CI and final cumulative regression remain required.

### Phase 10.1 — Cumulative code and dependency audit

Compared complete CI inventory artifacts 15972450465 (modernization base 414cf06) and 15980765067 (cleanup 07eb7c6), rather than relying on the compare API's 300-file cap. All 181 migration-file hashes and the journal are identical. All 109 schema paths remain; only session.schema.ts changed, extracting the identical device-info validation into a shared type while retaining the table definition. Environment inventory is identical. 32 → 27 runtime and 33 → 32 development direct dependencies; six removals, no additions or changes to remaining declared/resolved versions. Source hashes: 63 added, 28 removed, 178 modified. Static inventory: 1499 tracked files, 1195 code files, zero unreferenced source candidates, test-only candidates, unresolved local imports or nonliteral imports; 247 export-name candidates and 16 dependency candidates are heuristics (framework peers, ambient types and build tools remain deliberately retained). No blanket deletion or further dependency churn.

The actual tracked test list showed 136 suites under __tests__/unit and one source Jest suite outside that directory (money.util.spec.ts); no __tests__/integration suites. Correct test:unit to run the complete Jest suite sequentially, remove passWithNoTests from canonical and subscription-gate commands, and replace the nonfunctional test:integration filter with the existing two offline integration scripts through a small temporary-directory runner that propagates failures and cleans fixtures. CI uses these same package commands; database regression stays an independent disposable PostgreSQL job. No dependency or runtime changes, lockfile changes, or live provider access. Prior run 47632398294 passed 12 jobs at inspection; container still in progress. Final combined regression required. The 300-file compare cap precludes claiming complete source diff review; hash inventories provide comprehensive tracked TypeScript and migration comparisons, not semantic proof.

### Phase 10.2 — Final architecture and complexity assessment

Reviewed the full inventory artifact 15980411635 at f2419cbb and the lint log from the preceding documentation commit. 37 local Nest modules remain acyclic; 12 restricted schema-import declarations remain. The symbol inventory records 87 foreign-schema imports (including tests, type-only contracts and ownership-map ambiguity), 9 own-schema symbols outside repositories and 274 own-repository schema symbols. Four production runtime foreign repository imports were present (admin guard/session, content/media, payment/media and platform/shop-follow), plus three type-only import sites. Use the existing MediaReferenceService in ContentMediaService instead of injecting the media repository: retain sorted per-ID row locks, caller transaction, existence-before-owner error precedence and counter updates. Existing projection/existence behavior is equivalent; exercise the actual reference service in the unit test, assert both lock calls and no counter changes on missing references, and wire the real facade into the disposable database regression. No new abstraction, dependency or migration. Remaining three runtime foreign repository imports are explicit follow-up debt, not claimed resolved until inventory re-runs.

Largest implementations include order-read queries (650 lines), cart repository (597), campaign repository (567), order repository (534), shop repository (514), bulk tag-group import (472), OIDC and place-order workflows (424 each). Length alone is not evidence of overengineering; do not split cohesive query/transaction flows further without a concrete defect or measurable maintenance benefit. Keep schema-derived auth/cart/shop type contracts rather than copy database shapes or hide imports. The shared inventory settings loader and plant-detail shop lookup remain explicit read-boundary debt, not hidden by moving files. Admin session and payment/media coupling require deliberate security/ownership review; platform reporting remains a set-based read model. No lint suppression or graph changes. Previous run 47632563785 passed 12 jobs including the updated unit/integration entrypoints, with container verification still in progress at inspection. Final regression must confirm this targeted change and the final branch head.


### Phase 6.6 — Reverification after authentication consolidation

The Byte Forge dev snapshot 092e00cf8551c7b9c7c66b18ee67d9f0c66f213a passed all 13 jobs in [CI run 47995705824](https://github.com/shafayetullah7/byte-forge-backend/actions/runs/47995705824). Its lint log reports 0 errors and 12 restricted schema-import warnings (108 in the original cleanup baseline); static Nest metadata has 37 local modules with no cycles. The inventory job reports no unresolved local imports or files without static importers. Its 247 single-file exported-name candidates are heuristics, not confirmed dead code. [Inventory artifact](https://github.com/shafayetullah7/byte-forge-backend/actions/runs/47995705824/artifacts/16138452994). These measurements are from the CI logs, not a fresh extraction of the full artifact.

Search application code delegates SQL to its read repository and uses the subscription entitlement facade. The set-based localized search union remains intentional. Shop imports SubscriptionModule, while subscription's shop-existence function delegates to the shop owner without a reverse Nest module import. Preserve these boundaries, search ranking, entitlement filters and caller-owned transactions.

PaymentMethodLogoService now uses the existing MediaReferenceService instead of a foreign repository. The media facade exposes admin ownership verification and a locked image-reference check. Keep existence before ownership before locked type validation, the same image allowlist, existing errors, reference-count order and the caller transaction. No schema, provider, route or dependency changes. Re-run combined CI and inventory on the new head.

Remaining issues: the admin session guard and seller analytics repository coupling require separate review. Cross-domain reporting/read joins and persistence-derived type contracts remain explicit debt rather than reasons to introduce N+1 requests, cyclic modules or cosmetic aliases. Do not elevate the existing warnings to errors or delete exports based on the inventory heuristic alone.


Phase 6.6 continued: route the admin guard's existing session activity predicate through AdminSessionService, preserving the exact revoked/logout/expiry rules, session binding and refresh behavior. Route the seller analytics follower count through the shop-owned ShopFollowerCountQuery; preserve parallel aggregation, read semantics and the original count SQL. Remove the corresponding SessionRepository and ShopFollowRepository Nest exports; providers remain owned by their modules. Update the real disposable platform runtime fixture and admin guard unit fixture. Existing reporting joins remain intentional. The preceding Aponika graph refactor passed CI run 47998980697. Byte Forge run 47999110390 passed 12 of 13 jobs (lint only: two Prettier errors fixed here). Full new-head verification is required.


Phase 6.6 contract and cleanup pass: reviewed issuer/consumer JWT algorithms, issuer and resource audience, token/revocation/status route paths, refresh and failure semantics. Add a loopback integration fixture exercising the compiled Byte Forge verifier with real RSA keys and HTTP responses matching the Aponika status contract; no live credentials or external provider traffic. Remove the explicitly deprecated URL-only federated logout helper and its legacy-only test; the mounted controller and existing HTML logout tests use completeFederatedLogout. Fix the one Prettier finding in run 48000973056. The inventory log for that run reported 1,515 tracked files, 1,211 code files, zero unresolved local imports, zero files without static importers and 247 exported-name candidates. Framework entrypoints, transitive peer dependencies, type declarations and test-only names cannot safely be deleted based on that heuristic. No broad deletions, migration or runtime route changes. The new fixture validates consumer behavior, not a deployed cross-repository end-to-end connection; production configuration and staged rollout remain release gates.


### Phase 6.6 — Final verified architecture checkpoint (2026-12-08)

The code-bearing snapshot `fc3f220cbb91628de5d92dbb7e1e777b21ee0d22` passed all 13 jobs in [CI 48001992607](https://github.com/shafayetullah7/byte-forge-backend/actions/runs/48001992607): 729 unit tests in 145 suites, 38 HTTP contract tests in 4 suites, 37 acyclic local Nest modules, 0 lint errors, 10 schema-import warnings, no known production/development dependency vulnerabilities. The final inventory log reports 1,520 tracked files, 1,216 code files, no unresolved local imports or files without static importers, and 247 heuristic export candidates. The last two direct runtime reads were moved to inventory and shop-owned contracts without SQL or API changes. Remaining warnings concern persistence-derived types; retain efficient reporting joins and transaction ownership. See [Phase 6.6 verification](phase-6.6-verification.md) for scope, exact refs and remaining gates. Architecture review complete on this snapshot, not production release approval. No merge or deploy authorized.


### Phase 7–10 reconciliation — Current dev checkpoint

The existing Phase 7 lifecycle helper, production non-root image, explicit runtime migrations, production seed refusal, pinned Phase 8 setup action and uncached frozen installs are still present. The current code snapshot passed all 13 jobs (48001992607), including infrastructure, inventory, dependency, contract, runtime and test gates. Phase 9 readiness evidence was refreshed in 72f8135; Phase 10's cumulative verification and bounded cleanup were extended by Phase 6.6. Do not replay those completed steps. Resolve the previously documented absence of a test environment template: add .env.test.example with separate test project, database, published ports and test OIDC client; no real provider credentials. CI validates rendered test Compose isolation and git ignore rules without starting test containers. Legacy docker:test semantics are unchanged; the template is not proof of a full test-stack startup. Production provisioning, live provider/browser acceptance, full historical OpenAPI classification and release operations remain tracked in release-readiness.md.
