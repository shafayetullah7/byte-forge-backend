# Backend modernization — Phase 0 baseline

Recorded 2026-12-05. Baseline application commit: [268b562](https://github.com/shafayetullah7/byte-forge-backend/commit/268b56243d4676b46f94ce4c3f9c2c657c65c259) on dev. Working branch: refactor/backend-modernization. No application code, dependency, migration, or deployment changes are authorized in this phase.

## Recorded CI evidence

[Baseline CI run 47492731665](https://github.com/shafayetullah7/byte-forge-backend/actions/runs/47492731665), clean Linux runner, Node 22 / pnpm 10.24.0, frozen lockfile.

| Check | Result |
| --- | --- |
| Install | Passed |
| Lint | 416 errors, 107 warnings; 305 errors potentially auto-fixable |
| Typecheck | TS2349 at tests/app.e2e-spec.ts:20 (namespace import of Supertest is not callable) |
| Tests | 55/57 suites; 246/248 tests passed |
| Build | Passed |

Known failing tests: create-seller-subscription-checkout.command.spec.ts and redeem-subscription-coupon.command.spec.ts use a fixed December 1, 2026 expiry without freezing time in the failing cases. Preserve the active-subscription rejection rule; fix the test clocks, not the business rule. The order test suite killed by SIGKILL on the developer machine passed in sequential CI. Local EACCES on dist cleanup was not reproduced in CI; investigate Docker bind-mount ownership rather than changing build semantics. The E2E starter test expects Hello World at / and needs a real app-contract test, not merely an import fix.

## Runtime and dependency baseline

Node 22 in CI and Docker; package engines >=22. pnpm 10.24.0; no .nvmrc found at the baseline commit. Declared versus locked versions differ: NestJS common/core/platform-express 11.1.19, TypeScript 5.9.3, Drizzle ORM 0.44.7 (override), Drizzle Kit 0.31.10, Zod 4.3.6, nestjs-zod 5.3.0, Jest 30.3.0, ESLint 9.39.4, Prettier 3.8.3, Gemini legacy SDK 0.24.1, Stripe 22.5.0, pg 8.20.0. Full direct dependency versions and lockfile hash are collected by the inventory tool. Do not resolve upgrade targets from stale version tables: verify stable registry versions, compatibility and upstream migration guides in the relevant phase. Keep the baseline lockfile unchanged until the planned upgrade.

## Reproduce

From a clean checkout of the working branch, with Node 22 and pnpm 10.24.0 installed:

```sh
pnpm install --frozen-lockfile
node scripts/capture-modernization-baseline.mjs > /tmp/byte-forge-baseline.json
pnpm exec eslint "{src,apps,libs,test}/**/*.ts"
pnpm exec tsc --noEmit
pnpm test --runInBand
pnpm build
```

Run each check independently so known failures do not mask later results. CI implements independent checks and uploads the inventory artifact. Save the Phase 0 artifact outside the repository before its retention expires; compare later inventories against it. A JSON inventory is intentionally generated rather than checking in a large, easily stale snapshot. The script records commit, tracked dirty state, runtime, declared/resolved direct dependencies, lockfile hash, static controller/route decorators, method signatures, test paths, source/config hashes, journal entries and SQL/schema hashes, and environment variable names only. It does not load environment files, run migrations, launch the app, or call integrations. Static routes are not a resolved runtime OpenAPI document; dynamic routes, custom decorators and guards may require manual/runtime verification. A changed source hash is a review signal, not a behavior-regression verdict.

## Application contracts to protect

- User OIDC login/callback, refresh, session probe, soft logout and federated logout. Existing identity linking requires verified IdP email; preserve subject mapping, nonce, issuer/audience verification, CSRF, cookie attributes, redirects and error behavior. Admin authentication remains local, with OTP registration and sessions. See src/modules/auth/README.md.
- Guest and authenticated cart ownership/merge; buyer addresses and checkout; seller shop verification, product/variant and inventory management; public catalog, content and search; reviews; admin taxonomy, shop, user and subscription operations.
- Subscriptions: plan availability, entitlements, expiry, coupons, Stripe checkout/portal, webhook signature and duplicate-event handling. Protect monetary precision and transaction locking.
- Gemini plant drafts: structured bilingual outputs, media input, schema validation, retries and usage limits. Cloudinary, mail and event dispatch: preserve side effects and failure handling.
- Preserve global /api versioning, health endpoints, response envelopes, localization, status codes, pagination, access guards, request validation and transaction semantics. See docs/architecture.md and docs/api-contract-conventions.md where present.
- Before each high-risk change add or strengthen characterization tests around the affected contracts. Use disposable databases and mocked or sandbox integrations, never real customer data, production credentials or payment operations.

## Database and environment

Journal version 7, PostgreSQL dialect, 90 entries from 0000_green_gambit through 0091_goofy_vampiro; indices 24 and 25 absent at baseline. This is an observation, not proof of invalid migration history. Verify SQL/journal/snapshot consistency and a fresh and populated disposable PostgreSQL 15 database during database phase. Do not regenerate, renumber or delete history to make checks pass. Do not run push --force. Inventory includes SHA-256 hashes to detect incidental migration edits.

Configuration lives in src/_config/env.schema.ts, .env.example and .env.staging.example (if tracked); inventory reports names only. Review differences in example and schema keys, including Gemini, Stripe and OIDC, before production packaging. Drizzle configuration currently logs DB_PASSWORD: remove secret logging in the next infrastructure/security cleanup, without printing any credential in reports. Obsolete CD targets the home server; leave it untouched in Phase 0 and remove it in Phase 1 before any main merge. Standalone observability is excluded by branch ancestry.

## Deferred baseline verification and phase gates

Existing unit/build results are captured; E2E and runtime OpenAPI capture, live provider contract checks (sandbox only), migration replay, transaction concurrency and performance baselines have not been executed. Do not describe those as passing. The Phase 0 exit condition is reproducible source/CI evidence and an explicit outstanding-verification register; runtime characterization is a prerequisite for modifying each affected domain and for the final sign-off. Fix the existing E2E harness before relying on it. Record actual results, compare equivalent fixtures, and document intentional security behavior changes. No Contabo deployment, no changes to main/dev, no other repository changes, and no branch deletion.

## Architecture and code-quality debt

Retain the modular monolith. Existing ESLint overlapping no-restricted-imports settings can override earlier restrictions; fix rule composition during architecture cleanup. Separate mechanical formatting from semantic typing fixes. Do not weaken rules, hide failures, or change expected behavior merely to pass CI. Use module-owned repository access and typed boundaries, preserve cross-module atomic transactions. See docs/REFACTOR_COMPLETE.md and docs/cross-module-transactions.md.

## Phase sequence

0 baseline; 1 obsolete infrastructure; 2 existing defects; 3 Node/pnpm; 4 compiler/tooling; 5 Nest/HTTP; 6 Drizzle/database; 7 integrations/dependencies; 8 module boundaries; 9 domain cleanup; 10 security/reliability; 11 behavior verification; 12 final review and merge into dev only. All phase changes must be separately reviewable. The existing red baseline is not a license for new failures; by Phase 2 lint errors, type errors and existing failing unit tests should be resolved. Architecture warnings are tracked until Phase 8. Final target is zero lint errors/warnings, passing tests/build and documented behavior parity.
