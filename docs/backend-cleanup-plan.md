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
