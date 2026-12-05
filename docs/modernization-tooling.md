# Phase 4 — development tooling modernization

Verified runtime parent: 1947e795c2f94513b5dd7b7d1436622e69dc94ed.

The first candidate updates the existing lint, formatter, Jest, Supertest, SWC and compiler ecosystem. NestJS framework/CLI major upgrades remain in Phase 5. The temporary candidate job resolves stable npm tags, emits a reviewable dependency diff and runs checks without pushing generated files or changing dev/main. Commit the generated manifest and lockfile only after reviewing changes. New diagnostics must be fixed, not suppressed.

TypeScript 7 is the current target, but the JS compiler API remains required by Nest CLI, typescript-eslint, ts-jest and scripts/capture-modernization-baseline.mjs. TypeScript 6.0.3 is an intermediate compatibility target, not an assertion that 7 is impossible. Evaluate the upstream supported side-by-side approach after migrating deprecated config options; avoid an unsupported peer override or a build rewrite. See https://typescript-eslint.com/users/dependency-versions/ and https://docs.nestjs.com/migration-guide.

Lint now includes the actual tests/ directory, uses a non-mutating default command, and exposes lint:fix separately. Preserve current architecture warning policy until Phase 8. Keep all existing test cases.

Checkpoints: resolve and review dependency candidate, fix compiler resolution/rootDir issues while retaining CommonJS and decorator metadata, verify new ESLint rules, tighten existing compiler flags independently, validate unit/HTTP tests, build and container compatibility, then consolidate. No runtime package upgrades in this first group.

## Candidate applied

CI run 47497736951 resolved the latest tooling versions, with TypeScript 6.0.3 as the compatibility checkpoint. Its initial installation stopped at the native @parcel/watcher 2.6.0 build script. Approve this reviewed version explicitly. The generated version-specific release-age exceptions are confined to SWC 1.16.30 and its matching platform binaries; review before consolidation. Application dependency declarations are unchanged. The generated manifest and lockfile were verified against CI-produced Git blob hashes. Compiler configuration preserves CommonJS output and dist/main.js, removes deprecated baseUrl, and uses supported TS6 bundler resolution; runtime alias and Nest/Jest compatibility require testing.

## TypeScript 7 candidate and declaration policy

Run 47498058350 verified the official side-by-side compiler installation: native tsc 7.0.2, tsc6 and the JS API 6.x. All 57 unit suites (248 tests) and the HTTP smoke suite (2 tests) passed. Both compilers and the Nest build reported TS2883 portability errors solely while generating public declaration types for the existing Drizzle schemas and DTOs. This is a private executable service, not a published TypeScript library (package.json private=true, no types entry or exports). Remove unnecessary declaration emission; keep source type checking, declaration inference within the program, decorator metadata, and all runtime compilation behavior. Any future shared SDK must explicitly define its own public declaration build. The candidate manifest and lockfile were reconstructed and verified against the CI-produced Git blob hashes. CI now verifies the actual native compiler version and TypeScript 6 API, and checks both compilers independently. Enable strictBindCallApply and noFallthroughCasesInSwitch; inventory remaining strict flags independently before enabling them. The temporary strictness diagnostic job is not a release gate until the existing defects are resolved. No schema edits or migration regeneration are required for the declaration-policy change.

## Strict mode

Run 47509387824 passed all nine CI jobs, including both compilers, unit and HTTP tests, production build, and container checks. The remaining strictness inventory reported two TS7053 errors in the media lookup, zero strictFunctionTypes errors, and 210 TS2564 fields across five response DTO files and the login event payload. The media lookup now has a typed accumulator whose missing values are explicit. Required DTO/event fields are marked as populated by their producer using definite-assignment declarations; this retains the existing required property types, class identities and emitted field semantics, without inventing defaults or making fields optional. Full strict mode is enabled via strict: true, with no disabled constituent strict flags. The diagnostic-only job is removed; both compilers now enforce strict mode in normal CI. No dependency or migration changes are needed.
