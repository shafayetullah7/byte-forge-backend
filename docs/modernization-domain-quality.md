# Phase 9 — Domain-level code quality

## First pass: read paths

Order dashboards now aggregate in PostgreSQL rather than materializing full order histories. Seller and admin share one aggregation implementation. Buyer statistics remain group-based: a group may appear in multiple status categories, and totalSpent retains the historical rule of counting an entire group once if any order is completed, rounded to a whole currency unit. Seller/admin revenue counts completed orders only and retains two decimal places. Exact numeric SQL arithmetic avoids floating-point accumulation; boundary rounding can differ from the old floating-point implementation.

Buyer address list/detail queries now use the owning repository. List pagination applies page and limit to results, counts all matching rows, retains existing type filtering (both means no filter), and orders by creation time with an ID tie-breaker. The prior implementation returned all rows despite pagination metadata; callers that need all addresses must paginate. Sort/search parameters retain existing behavior (not applied). No routes, schema or dependency changes.

## Follow-up

Audit remaining unbounded reads, duplicate domain rules, and transaction edge cases using concrete findings. Do not mechanically move working SQL or add wrappers solely for layer purity. Regression coverage for these changes runs within the disposable PostgreSQL CI suite.

## Shared domain rules

Buyer and seller cancellation retain separate authorization, transition checks, idempotency, response mapping and event payloads. A single persistence helper handles payment synchronization, saving, inventory release and status history under the caller's existing transaction. Article and campaign edit/delete policies use the same canonical functions; their distinct submission content requirements and error messages remain separate. Compatibility exports remain for existing policy callers.

## Pass-through integration cleanup

Order now uses the already-exported UserQueryService and ReviewQueryService directly. Removed the two single-method adapters and their integration module. The cart adapter remains because it composes cart reads and writes. Transaction arguments, checkout ownership checks and review enrichment are unchanged. Existing checkout tests exercise the direct user service mock; full application smoke verifies dependency injection. The remaining architecture checks run in CI.

## Transaction consistency: address mutations

All address mutations serialize on the owner row. The owner lock uses PostgreSQL FOR NO KEY UPDATE, which remains exclusive against other address mutations but is compatible with foreign-key KEY SHARE locks used by checkout inserts. Address deletion uses the affected-row result instead of a preliminary ownership read; a concurrently deleted or foreign-owned address returns 404. Default clearing touches only current defaults, avoiding timestamp churn for unaffected addresses. Location validation during creation now uses the same transaction. No guarantee is claimed for arbitrary external SQL writers bypassing these commands. The regression suite exercises competing default selection and deletion, ownership and key-share compatibility.

## Final review

The Phase 9.4 baseline (a1cc7d1, workflow 47608047633) passed all 12 CI jobs, including 108 Jest suites and 518 tests. Final review adds idempotent empty address updates: an empty PATCH returns the owned row without changing its timestamp; missing or foreign-owned rows still return 404. This last change requires its own CI verification. No new dependencies, migrations or routes were introduced. Existing address pagination and exact decimal rounding changes are described above. Exhaustive dead-code analysis, production-scale benchmarks and security review remain outside this targeted phase.
