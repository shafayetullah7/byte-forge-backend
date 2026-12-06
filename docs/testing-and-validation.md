# Testing and Validation Guide

## Baseline Commands
- Typecheck: `pnpm typecheck`
- Lint: `pnpm lint`
- Unit tests: `pnpm test:unit` (all source Jest suites; `pnpm test` supports targeted arguments)
- Offline SDK and loopback integration regression: `pnpm test:integration` (builds first; no live provider or database)
- HTTP contract tests: `pnpm test:e2e --runInBand` (isolated health routes, not full browser E2E)
- TypeScript 6 compatibility API: `pnpm exec tsc6 --noEmit`
- Build: `pnpm build`
- Architecture: `node scripts/verify-module-graph.mjs` and `node scripts/verify-lint-boundaries.mjs`
- Contract comparator and Compose helper tests: `node --test scripts/compare-openapi-contract.test.mjs scripts/compose-command.test.mjs`
- Coverage: `pnpm test:cov`

## What to Run by Change Type

### Controller/DTO-only changes
- Typecheck
- Lint
- Feature-level unit tests

### Service/repository logic changes
- Typecheck
- Lint
- Unit tests around use-case
- E2E tests for changed endpoint behavior (recommended)

### Schema-related changes
- Typecheck
- Lint
- Affected feature tests
- Manual smoke test for endpoints impacted by changed fields

### Order lifecycle/status transitions
- Validate allowed and blocked transitions
- Validate history rows are written
- Validate stale update behavior (`409`) where expected
- Validate cancellation constraints per actor

## API Regression Checklist
- Request body/query/path still validates as expected
- Response envelope and shape unchanged unless planned
- i18n keys exist for new user-facing messages
- Auth guards and ownership checks still applied

## Fast Sanity for Local Iteration
1. `pnpm typecheck`
2. run only nearest tests
3. smoke invoke changed endpoint

## CI and release verification

The CI workflow is the canonical runnable definition for full HTTP, database migration/runtime, integration, production container and dependency checks. Full PostgreSQL fixtures require the disposable databases and environment used by CI; never point them at production. The historical OpenAPI archive is versioned in Git and compared against the actual runtime document. Route removals fail CI; other contract differences are reported for review. A green run is not a substitute for live provider, frontend/browser, backup/restore or load verification.
