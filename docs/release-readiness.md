# Release readiness and outstanding work

**Status: backend cleanup verification in progress; not approved for production.** Evidence inspected on 2026-12-06. This is the current release checklist, not a new implementation plan or permission to merge or deploy.

## Verified backend evidence

| Check | Latest inspected evidence |
| --- | --- |
| Complete CI | [47631900036](https://github.com/shafayetullah7/byte-forge-backend/actions/runs/47631900036), all 13 jobs passed on documentation commit 2030bd6; prior code-bearing commit dda0c79 also passed all 13 in [47631618048](https://github.com/shafayetullah7/byte-forge-backend/actions/runs/47631618048) |
| Latest module documentation | [47632094485](https://github.com/shafayetullah7/byte-forge-backend/actions/runs/47632094485) passed 12 jobs at inspection; container job still running |
| Unit tests | 667 tests in 137 suites passed in run 47632094485 |
| Architecture | 37 local Nest modules, no static cycles; 12 schema-import warnings, no lint errors (108 warnings in original modernization evidence) |
| Inventory | No unresolved local imports, nonliteral imports or source-file candidates without static importers in the latest inventory; heuristic export candidates are not proof of dead code |
| API contract | 232 baseline operations, 233 candidate operations, zero removals, added GET /health/ready; 225 existing operations reported with structural differences (217 security, 140 responses, 38 parameters, 30 request bodies; overlapping counts), one unresolved historical reference |
| Production image | 207,938,768 bytes (~198.3 MiB) in run 47631618048; no comparative image-size baseline |
| Dependency gate | Zero high/critical advisories; one low and one moderate advisory remain in run 47632094485 |

No live provider, production database or server was accessed. The final branch HEAD still needs its own uninterrupted CI run.

## Release-blocking acceptance work

| ID | Finding or verification gap | Acceptance |
| --- | --- | --- |
| R1 | Earlier client inspection found admin refresh missing CSRF/SSR forwarding and global refresh state, storefront canonical CSRF/SSR retry mismatch, address list pagination loss and old admin token-response typing. Current client branches have not been re-inspected in this phase. | Reinspect the target storefront/admin refs, fix confirmed findings on their own branches, test browser and SSR authentication, concurrent refresh, cookie propagation, >10 addresses, filters and checkout. Do not weaken backend guards. |
| R2 | Latest OpenAPI comparison reports 225 structural differences versus the historical baseline (earlier register listed 54). This is not 225 proven breaking changes. | Review the current comparison artifact, classify differences and exercise affected client requests/responses. Retain the historical unresolved reference as a baseline limitation. |
| R3 | Production configuration, explicit migrations and recovery are not rehearsed on an actual target environment. Legacy default-admin/master seeding is blocked in production. | Confirm intended release base, migration ledger, separate reviewed production provisioning, backup/restore rehearsal, secret and cookie configuration, HTTPS/proxy trust and private database access. Never rewrite migration history or run legacy fixture seeding in production. |
| R4 | Real provider and browser integration evidence is absent. | Verify OIDC login/refresh/logout, Stripe checkout/webhooks including redelivery, Cloudinary upload/deletion, Gemini and real SMTP as applicable with approved test credentials. |
| R5 | Two transitive advisory findings remain. | Review exposure and upstream fixes, record remediation or explicit risk acceptance; keep high/critical gate. |
| R6 | No production load baseline, monitoring or operational recovery exercise. | Measure representative latency, concurrency, database pool/locks, resource use and readiness; define alerting, retention and rollback. No deployment automation is configured. |
| R7 | Final candidate has not completed combined CI. | All 13 jobs green on the exact final candidate, review migration/contract reports and confirm intended merge target. |

## Dependency review

The current production audit reports these two advisories through Drizzle Kit, retained for explicit production migrations:

| Severity | Advisory | Fixed version | Remaining decision |
| --- | --- | --- | --- |
| Moderate | [GHSA-67mh-4wv8-2f99](https://github.com/advisories/GHSA-67mh-4wv8-2f99), esbuild development server through @esbuild-kit/esm-loader and @esbuild-kit/core-utils | >=0.25.0 | Review migration tooling use and compatible upstream remediation. |
| Low | [GHSA-g7r4-m6w7-qqqr](https://github.com/advisories/GHSA-g7r4-m6w7-qqqr), esbuild Windows development server via tsx | >=0.28.1 | Alpine production does not establish absence of Windows development exposure; review tooling use. |

The earlier moment advisory is no longer reported in the current audit. No finding is suppressed or treated as risk-accepted. Do not force incompatible overrides or remove the migration CLI just to achieve a clean report.

## Tracked technical debt (not automatic refactor tasks)

- Boundary exceptions: existing foreign repository consumers (admin session guard, content/payment media and platform shop-follow), schema-derived mapping contracts and direct read dependencies. Retain efficient read models and transaction semantics; address concrete coupling rather than force zero warnings.
- Process-local request limits and reusable admin refresh tokens: review security requirements before adding distributed rate limiting or refresh rotation. Multi-replica deployment requires shared abuse controls.
- Best-effort notifications and provider reconciliation: assess durable outbox only if delivery guarantees become a requirement; avoid blanket retries of ambiguous external writes.
- Remaining full endpoint authorization matrix, frontend rendering/XSS review, image OS and development dependency audit, historical secret scanning and operational security checks. No OWASP compliance certification is claimed.
- Missing dedicated test environment template and legacy Compose test lifecycle; use the canonical CI and pnpm test commands. Production provisioning is R3, not the legacy default seed.
- Performance improvements so far are structural; no claim of measured production throughput. Keep the measured cache decision (clean installs faster than the pilot).

## Sources and ownership

Use [cleanup evidence](backend-cleanup-plan.md), [historical client compatibility register](modernization-release-signoff.md), [security evidence](modernization-security.md), [verification evidence](modernization-verification.md), and the [CI workflow](../.github/workflows/ci.yml). Update this register with commit/run evidence when an item is resolved. Backend cleanup does not authorize changes to other repositories, production operations or branch deletion.
