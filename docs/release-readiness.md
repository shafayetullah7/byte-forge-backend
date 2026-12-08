| R1 | Client compatibility implementation and final storefront built-server smoke passed in [48028149905](https://github.com/shafayetullah7/byte-forge-frontend/actions/runs/48028149905). See [R1 client evidence](r1-client-compatibility.md). | Complete browser checks and real provider integration under R4. Do not weaken backend guards. |

**Status: Phase 6.6 architecture review completed on the verified code snapshot; not approved for production.** Evidence inspected on 2026-12-08. This is the current release checklist, not a new implementation plan or permission to merge or deploy.

## Verified backend evidence

| Check | Latest inspected evidence |
| --- | --- |
| Complete CI | [48001992607](https://github.com/shafayetullah7/byte-forge-backend/actions/runs/48001992607), all 13 jobs passed on code snapshot `fc3f220cbb91628de5d92dbb7e1e777b21ee0d22` |
| Latest architecture evidence | See [Phase 6.6 final verification](phase-6.6-verification.md); documentation-only closure follows the verified code snapshot |
| Unit tests | 729 tests in 145 suites passed; separate HTTP contract smoke: 38 tests in 4 suites |
| Architecture | 37 local Nest modules, no static cycles; 10 schema-import warnings, no lint errors (108 warnings in original modernization evidence) |
| Inventory | 1,520 tracked files, 1,216 code files; no unresolved local imports, nonliteral imports or files without static importers; 247 exported-name heuristic candidates |
| API contract | Historical comparison: 232 baseline operations, 233 candidate operations, zero removals, added GET /health/ready; 225 structural differences, not proven breaking changes. [Latest comparison artifact](https://github.com/shafayetullah7/byte-forge-backend/actions/runs/48001992607/artifacts/16142141328) generated; full artifact not re-inspected during closure |
| Production image | 195,425,075 bytes (~186.4 MiB) in run 48001992607, compared with historical 207,938,768 bytes (~198.3 MiB); CI measurements, not production memory or latency |
| Dependency gate | Both production and development dependency audits reported no known vulnerabilities in run 48001992607 |

No live provider, production database or server was accessed. The exact code-bearing snapshot passed all 13 jobs. Documentation-only changes do not establish a new CI result; recheck the actual merge candidate before release.

## Release-blocking acceptance work

| ID | Finding or verification gap | Acceptance |
| --- | --- | --- |
| R1 | Client compatibility corrections implemented; admin and backend regression gates verified, storefront final route/checkout verification pending. See [R1 client evidence](r1-client-compatibility.md). | Verify final storefront CI, complete browser checks (login, concurrent refresh, logout/account switching, filters, >10 addresses and checkout), and real provider integration under R4. Do not weaken backend guards. |
| R2 | Latest OpenAPI comparison reports 225 structural differences versus the historical baseline (earlier register listed 54). This is not 225 proven breaking changes. | Review the current comparison artifact, classify differences and exercise affected client requests/responses. Retain the historical unresolved reference as a baseline limitation. |
| R3 | Production configuration, explicit migrations and recovery are not rehearsed on an actual target environment. Legacy default-admin/master seeding is blocked in production. | Confirm intended release base, migration ledger, separate reviewed production provisioning, backup/restore rehearsal, secret and cookie configuration, HTTPS/proxy trust and private database access. Never rewrite migration history or run legacy fixture seeding in production. |
| R4 | Real provider and browser integration evidence is absent. | Verify OIDC login/refresh/logout, Stripe checkout/webhooks including redelivery, Cloudinary upload/deletion, Gemini and real SMTP as applicable with approved test credentials. |
| R5 | Earlier advisory findings are no longer reported in the current CI audit. | Resolved for the verified snapshot; continue the automated vulnerability gate and reassess on dependency changes. |
| R6 | No production load baseline, monitoring or operational recovery exercise. | Measure representative latency, concurrency, database pool/locks, resource use and readiness; define alerting, retention and rollback. No deployment automation is configured. |
| R7 | Combined CI passed on the final Phase 6.6 code snapshot. | Recheck the actual merge candidate and review migration/contract artifacts before production approval. |

## Dependency review

The 2026-12-08 production and development audits reported no known vulnerabilities. Earlier esbuild advisory findings GHSA-67mh-4wv8-2f99 and GHSA-g7r4-m6w7-qqqr are historical, not current audit findings. No claim of vulnerability-free software is made; the gate depends on known advisories and current dependency resolution. Preserve explicit migration tooling and avoid incompatible overrides.

## Tracked technical debt (not automatic refactor tasks)

- Boundary exceptions: the identified admin session guard, payment/media and platform/shop-follow direct repository dependencies were encapsulated; inventory settings and plant shop identity reads moved under owner modules. Ten remaining lint warnings concern schema-derived auth, cart and shop type contracts. Preserve deliberate set-based reporting joins and transaction semantics; do not force zero warnings with aliases or copied row shapes.
- Process-local request limits and reusable admin refresh tokens: review security requirements before adding distributed rate limiting or refresh rotation. Multi-replica deployment requires shared abuse controls.
- Best-effort notifications and provider reconciliation: assess durable outbox only if delivery guarantees become a requirement; avoid blanket retries of ambiguous external writes.
- 94 documented admin operations verified for anonymous, CSRF-only and revoked-session denial; remaining frontend rendering/XSS review, image OS and development dependency audit, historical secret scanning and operational security checks. No OWASP compliance certification is claimed.
- Dedicated test environment template is now provided; legacy Compose test lifecycle remains an application startup workflow, not the automated test suite. Use the canonical CI and pnpm test commands. Production provisioning is R3, not the legacy default seed.
- Performance improvements so far are structural; no claim of measured production throughput. Keep the measured cache decision (clean installs faster than the pilot).

## Sources and ownership

Use [cleanup evidence](backend-cleanup-plan.md), [historical client compatibility register](modernization-release-signoff.md), [security evidence](modernization-security.md), [verification evidence](modernization-verification.md), and the [CI workflow](../.github/workflows/ci.yml). Update this register with commit/run evidence when an item is resolved. Backend cleanup does not authorize changes to other repositories, production operations or branch deletion.
