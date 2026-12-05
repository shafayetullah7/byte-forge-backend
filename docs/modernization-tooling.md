# Phase 4 — development tooling modernization

Verified runtime parent: 1947e795c2f94513b5dd7b7d1436622e69dc94ed.

The first candidate updates the existing lint, formatter, Jest, Supertest, SWC and compiler ecosystem. NestJS framework/CLI major upgrades remain in Phase 5. The temporary candidate job resolves stable npm tags, emits a reviewable dependency diff and runs checks without pushing generated files or changing dev/main. Commit the generated manifest and lockfile only after reviewing changes. New diagnostics must be fixed, not suppressed.

TypeScript 7 is the current target, but the JS compiler API remains required by Nest CLI, typescript-eslint, ts-jest and scripts/capture-modernization-baseline.mjs. TypeScript 6.0.3 is an intermediate compatibility target, not an assertion that 7 is impossible. Evaluate the upstream supported side-by-side approach after migrating deprecated config options; avoid an unsupported peer override or a build rewrite. See https://typescript-eslint.com/users/dependency-versions/ and https://docs.nestjs.com/migration-guide.

Lint now includes the actual tests/ directory, uses a non-mutating default command, and exposes lint:fix separately. Preserve current architecture warning policy until Phase 8. Keep all existing test cases.

Checkpoints: resolve and review dependency candidate, fix compiler resolution/rootDir issues while retaining CommonJS and decorator metadata, verify new ESLint rules, tighten existing compiler flags independently, validate unit/HTTP tests, build and container compatibility, then consolidate. No runtime package upgrades in this first group.

## Candidate applied

CI run 47497736951 resolved the latest tooling versions, with TypeScript 6.0.3 as the compatibility checkpoint. Its initial installation stopped at the native @parcel/watcher 2.6.0 build script. Approve this reviewed version explicitly. The generated version-specific release-age exceptions are confined to SWC 1.16.30 and its matching platform binaries; review before consolidation. Application dependency declarations are unchanged. The generated manifest and lockfile were verified against CI-produced Git blob hashes. Compiler configuration preserves CommonJS output and dist/main.js, removes deprecated baseUrl, and uses supported TS6 bundler resolution; runtime alias and Nest/Jest compatibility require testing.
