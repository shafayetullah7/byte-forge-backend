# Phase 11 — Comprehensive verification

> Historical modernization evidence. For current release criteria and updated counts, use [release readiness](release-readiness.md). The temporary baseline artifact mentioned in earlier entries was subsequently replaced with the immutable archive in Git.

## 11.1 API contract and backward compatibility

Phase 10 run 47610248193 passed 12/13 checks, including 586 unit tests (previous run) and the full application security smoke. The production dependency audit passed its high/critical gate; it reported one low and two moderate findings, not a clean audit. The remaining three lint errors in the exception-filter test are corrected here.

Runtime OpenAPI is compared against the verified Phase 5 document (run 47514726653, artifact 15930563552). The comparison fails on removed method/path pairs, reports added routes and changed parameter, request-body, response and security fields, and resolves local references. It is not a full semantic schema compatibility proof; reported differences must be reviewed. The temporary CI comparison relies on an artifact expiring January 4, 2027, and must be replaced with a durable reviewed baseline at final sign-off.

Shared pagination documentation now matches the existing nested meta envelope. The Zod schema accepts empty pages (zero total pages), as the existing response service already produces. Regression tests characterize success, error and pagination envelopes without modifying their runtime JSON shape.

Intentional compatibility changes from earlier phases: cookie-only admin token delivery, CSRF headers on cookie-authenticated mutations, actual address pagination, validation and input size constraints, rate limits, provider error masking, and generic 401 login failures. See modernization-security.md and modernization-domain-quality.md. Frontend compatibility and live integration tests are still outstanding. Do not claim complete backward compatibility solely from route preservation.

## 11.2 Business workflow regression

Phase 11.1 run 47610607582 passed 11/13 jobs. Lint identified two formatting errors and one unsafe Jest matcher assignment; the OpenAPI comparator encountered an unresolved historical reference. These are corrected without relaxing the candidate reference check: the comparator records unresolved baseline references and reports affected operations as differences. The historical artifact is not fully valid, so schema parity is not certified.

Extend the disposable PostgreSQL commerce fixture with actual PlaceOrderCommand, CalculatePriceBreakdownQuery, CancelBuyerOrderCommand, cart/user/payment read facades, and the real subscription entitlement query. Verify an unsubscribed seller cannot receive orders; enabling entitlement permits a quote-matched COD checkout; only selected items are removed; payment and stock reservation persist; deterministic replay does not duplicate side effects; a foreign buyer cannot cancel; cancellation synchronizes the payment and releases stock exactly once; expired entitlement is inactive. Events are captured with an in-memory sink rather than delivering email. Existing regressions already cover competing reservations, COD settlement, numbering, public review visibility, articles, campaigns, media and AI quotas.

This is application-level integration testing of a single shop and selected variant, not a live browser multi-shop purchase or complete shipping lifecycle. The test uses only the isolated CI databases. No new dependencies or migrations.

## 11.3 Database integrity and migration verification

Run 47610890302 passed all 13 jobs. PostgreSQL 15 replayed all 90 migrations, preserved seeded data on repeat migration, produced identical fresh/populated schema dumps, and Drizzle generation reported no schema changes. The Git tree comparison with Phase 5 commit 3f6974fa2eeb2f8c7d65ffe998f4047d4c8b8806 found all 181 migration-history blobs identical (90 SQL, 90 snapshots and journal). The OpenAPI comparison reported 232 operations in both documents, with no route removals; documented schema changes still require review.

Commit an immutable manifest of the historical Git blob hashes and journal prefix. CI now detects modifications, missing files, nonmonotonic journal entries and missing snapshots while allowing appended forward migrations. The runtime regression verifies the actual PostgreSQL migration ledger against SHA-256 SQL hashes and journal timestamps, checks for unvalidated public constraints and invalid/not-ready public indexes, and directly exercises the existing inventory, cart, payment and review constraints. The disposable database guard requires local host, CI username and an allowed database name. The existing fresh/populated comparison and schema generation checks remain.

No schema edits or migration were necessary for these checks. Existing application-level invariants such as cross-table payment totals, inventory ownership, media reference counts and address default uniqueness are not universally enforced by database constraints. Do not introduce broad constraints or remove potentially redundant indexes without examining actual data and query plans; those would be separate forward migrations. Production migration ledger, backups and restoration, real data quality, and upgrades from older partially migrated installations remain unverified.

## 11.4 Concurrency and transaction verification

Seller status changes, shipping and cancellation previously mapped responses while holding a mutation transaction but acquired independent connections for product summaries and (where applicable) subscription entitlement. At pool saturation this can prevent every outstanding transaction from finishing. Pass the same optional transaction through the response helper, catalog facade, repository and entitlement read. Nontransactional callers retain their existing behavior; cancellation retains its existing entitlement-independent response policy. Remove duplicate raw transaction exception logging from DrizzleService while preserving automatic rollback and propagation.

Extend the real PostgreSQL checkout regression to four simultaneous equivalent requests and four concurrent cancellations. All checkout responses must identify the same committed order; stock reservation, cart deletion and notification are applied once. Cancellation must release stock once and emit one status event. Verify seller response mapping against a transaction-only executor that rejects independent pool access. This is a deterministic connection-acquisition regression, not a measured saturated production pool load test. Existing tests cover competing reservations, advisory locks, concurrent default addresses, media attachment/deletion, campaign moderation, webhook claims, OTP cooldown and AI quota claims.

Phase 11.3 database migration and runtime regression passed before this change; its container job was still running at the time of review. No dependency, migration, lock ordering or transaction isolation changes. A complete deadlock analysis under production traffic and external provider transaction latency remain unverified.

## 11.5 Performance and resource efficiency

The Phase 11.4 database regression passed; the container job was still running at initial review. Buyer order filtering formerly loaded every matching order's group ID into application memory and rebound them in count and pagination queries. Replace it with an SQL IN subquery, preserving the requirement that all filters match the same child order and returning complete groups. Matching IDs no longer cross the database/application boundary, and bound parameter counts do not grow with the number of matches. Filtered requests use two database round trips instead of three for nonempty results. Buyer ascending order is now honored; all three order lists use deterministic ID tie-breakers. Wishlist membership and list reads use owner-scoped subqueries instead of fetching the wishlist first (one query instead of two for existing lists).

PostgreSQL fixtures cover filters, no-match pages, null group IDs, sorting, full group contents, ownership, and wishlist membership. Existing wildcard matching and response shapes remain unchanged. No new index, cache, schema change or dependency is introduced. Offset pagination remains, as does the unpaginated wishlist contract; changing them requires a deliberate API decision. These are structural query improvements, not a measured latency or throughput claim. Production EXPLAIN ANALYZE, pool sizing and representative load benchmarks remain unverified.

## 11.6 Docker and production runtime verification

Phase 11.5 database, build, typechecks and full HTTP smoke passed; correct the wishlist mock and two formatting errors. The process now binds PORT (container/internal port), while APP_EXTERNAL_PORT is only the published host port. Production runs Node directly under Compose init, enables SIGTERM/SIGINT hooks, and closes the PostgreSQL pool after HTTP shutdown. DB_SSL=true now verifies server certificates; provide a trusted CA when using a private certificate authority. Port inputs must be integers in the valid TCP port range.

Preserve /health as liveness; add unversioned /health/ready to check PostgreSQL connectivity, returning 503 without provider details when unavailable. It does not assert migrations, external providers or complete business readiness. Production Compose uses readiness for its health check, drops Linux capabilities, prevents privilege escalation and allows 30 seconds for shutdown. The existing non-root user and private database network remain unchanged. CI runs the actual production image with deliberately distinct internal/host ports, applies migrations explicitly, checks readiness and HSTS, stops and restarts the database to distinguish liveness from readiness, then checks graceful container exit. The migration step remains operator-controlled rather than running on every app startup. No live server, remote database, external provider or production credentials were used. No image-size or load improvement is claimed.

## 11.7 Final regression and defect resolution

Phase 11.6 run 47611792929 passed 12 of 13 jobs, including the production-image, database and full HTTP checks. The sole lint failure was a formatting error in the readiness test; commit e3c9230 corrected it, and run 47611993716 passed lint. The latter run's OpenAPI comparison found 232 historical and 233 current operations, no removed operations, and one addition (GET /health/ready). It reported changes to 54 existing operations and one unresolved historical reference (#/$defs/__schema0). These counts describe the report before the comparator correction below, not a semantic compatibility certification.

The comparator previously discarded legitimate schema property names such as description and title while stripping documentation annotations, and only validated references encountered in overlapping operations. Preserve dictionary keys and validate local references throughout the candidate document; test annotation-only changes, property changes, new and unused components, recursive and escaped references, unresolved historical references and removed routes. CI runs these tests using Node's built-in test runner. No production code, dependencies or migrations are changed in this step.

The comparison remains a structural change report, not a proof of backwards compatibility. Review the reported request/response changes and known intentional security and validation changes with clients before deployment. The historical artifact expires January 4, 2027; Phase 12 must replace the temporary branch-specific comparison with a durable reviewed baseline. Existing architecture lint warnings, external-provider live integration, production load testing and actual deployment/restore verification remain outstanding. Do not silently downgrade the gates or suppress warnings to claim readiness.

## 12. Final cleanup and consolidation

### 12.1 Verification infrastructure and documentation

Phase 11.7 run 47612237252 passed 12 jobs; its container job was cancelled by a newer push, not a reported test failure. The preceding complete run 47611993716 passed all 13 jobs. The corrected comparator passed all five tests and again reported 232 historical operations, 233 candidate operations, zero removals, one addition and 54 operations with structural differences. One historical reference is unresolved. Run 47612237252 passed 118 unit suites (590 tests), and the production audit gate reported one low and two moderate vulnerabilities. Do not describe these as a clean audit or complete API compatibility.

The original Phase 5 OpenAPI archive is now retained under scripts/baselines/phase5-openapi.zip, with the extracted document's SHA-256 checked by CI. It is the exact original artifact, not a reconstructed schema or approved new contract. Remove the branch-specific comparison and the artifact-download dependency; perform comparison on all CI refs, including main pushes and pull requests. The one-time read-only recovery workflow is removed. The historical unresolved reference remains recorded rather than silently repaired.

Separate the legacy import error rule from the schema import warning rule: the earlier flat ESLint config overrode the error rule in most application files. Add a configuration regression check to the lint job. Before this correction, CI reported 108 schema import warnings (shop 23, catalog 17, subscription 16, auth 9, order 9, libs 9, cart 6, inventory 6, user 5, media 2, review 2, search 2, content 1, payment 1). Do not promote all warnings to errors or move working cross-domain code merely to satisfy folders; address ownership debt incrementally with regression coverage.

README and testing documentation now distinguish isolated HTTP tests, full application smoke, disposable database verification and deployment checks. The structural architecture overview lists 16 modules and the removed legacy directories. Remove inactive commented-out DATABASE_URL configuration without changing runtime configuration. Keep the reviewed version-specific pnpm release-age exceptions and dual TypeScript setup until a dedicated verified dependency/tooling update; neither is an unreviewed override.

### 12.2 Cumulative review and merge preparation

At a21ffea, the branch was 288 commits ahead of main and 191 ahead of dev, with zero commits behind either. The full Git tree had no src/api, src/common or src/_repositories files. Compared with dev, migration history is byte-identical. Compared with main, eight existing forward SQL migrations and eight associated snapshots are present, and the migration journal differs; no existing SQL or snapshot blob is changed or removed. These are inherited from the development history, not Phase 12 migrations. The modernization migration-history gate checks the original 90 migration SQL files, snapshots and journal prefix. Do not merge or deploy without reviewing the intended release base, especially the changes inherited from dev.

### Release checklist (pending unless verified against final HEAD)

- Complete all CI jobs on final branch HEAD; retain links and evidence.
- Review all 54 reported contract differences against actual client expectations; verify cookie/CSRF, pagination and input validation changes with storefront/admin clients. A stable historical baseline is not acceptance of the differences.
- Review the three reported dependency findings and accept or remediate explicitly; retain high/critical audit gate.
- Confirm target database history and backup/restore using a non-production rehearsal before applying forward migrations; never reset or regenerate existing migration history.
- Confirm production secrets, trusted reverse proxy, TLS, OIDC callbacks, real Stripe/Gemini/Cloudinary/SMTP behavior as applicable, and production resource measurements. No live credentials or server changes were used in modernization.
- Confirm the merge target and whether to retain or remove checkpoint branches. No branch deletion or merge is part of this cleanup.
