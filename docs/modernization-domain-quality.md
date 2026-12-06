# Phase 9 — Domain-level code quality

## First pass: read paths

Order dashboards now aggregate in PostgreSQL rather than materializing full order histories. Seller and admin share one aggregation implementation. Buyer statistics remain group-based: a group may appear in multiple status categories, and totalSpent retains the historical rule of counting an entire group once if any order is completed, rounded to a whole currency unit. Seller/admin revenue counts completed orders only and retains two decimal places. Exact numeric SQL arithmetic avoids floating-point accumulation; boundary rounding can differ from the old floating-point implementation.

Buyer address list/detail queries now use the owning repository. List pagination applies page and limit to results, counts all matching rows, retains existing type filtering (both means no filter), and orders by creation time with an ID tie-breaker. The prior implementation returned all rows despite pagination metadata; callers that need all addresses must paginate. Sort/search parameters retain existing behavior (not applied). No routes, schema or dependency changes.

## Follow-up

Audit remaining unbounded reads, duplicate domain rules, and transaction edge cases using concrete findings. Do not mechanically move working SQL or add wrappers solely for layer purity. Regression coverage for these changes runs within the disposable PostgreSQL CI suite.
