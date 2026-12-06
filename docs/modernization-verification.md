# Phase 11 — Comprehensive verification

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
