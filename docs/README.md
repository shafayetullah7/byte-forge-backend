# Backend documentation

This is the navigation index for the current Byte Forge backend. The repository remains a single NestJS deployment with PostgreSQL, not a distributed system. Source code, runtime OpenAPI and the executable CI workflow are authoritative for implemented behavior.

## Active guidance

| Subject | Canonical reference |
| --- | --- |
| Installation, Docker commands and local development | [Repository README](../README.md) |
| Module ownership, layers and dependency direction | [Architecture](architecture.md) |
| Shared database transactions | [Cross-module transactions](cross-module-transactions.md) |
| Implementing endpoints and domain changes | [Backend playbook](backend-playbook.md) |
| Validation, DTOs, responses and API compatibility | [API conventions](api-contract-conventions.md) |
| Checks and verification scope | [Testing and validation](testing-and-validation.md), [CI workflow](../.github/workflows/ci.yml) |
| Security posture and known limitations | [Modernization security evidence](modernization-security.md) |

## Verification and release evidence

These documents record evidence at particular commits, not permanent guarantees.

- [Phase 6.6 architecture verification](phase-6.6-verification.md): final verified architecture checkpoint.
- [Backend cleanup plan and evidence](backend-cleanup-plan.md): latest cleanup phases, decisions and residual debt.
- [Modernization verification](modernization-verification.md): prior modernization regression evidence.
- [Release readiness and outstanding work](release-readiness.md): current prioritized register and acceptance checklist.
- [Historical release compatibility register](modernization-release-signoff.md): original client findings and operation-level evidence, retained for comparison.
- [Historical OpenAPI baseline provenance](../scripts/baselines/README.md): immutable contract comparison input.

A passing backend CI run is not deployment approval. Client compatibility, live providers, production provisioning, backup/restore and performance verification remain separate release concerns.

## Historical archive (preserved in place)

The following records describe earlier migrations, not instructions to execute again. Original paths are retained so existing references and historical links continue to work.

- [Structural migration plan](refactor-phases.md), [baseline](refactor-baseline.md), [migration playbook](refactor-playbook.md), and [August 2026 completion record](REFACTOR_COMPLETE.md).
- [Modernization baseline](modernization-baseline.md) and [modernization architecture snapshot](modernization-architecture.md).

For new work, follow the active guides above rather than replaying historical plans or using stale operational commands.
