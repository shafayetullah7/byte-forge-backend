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
