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
