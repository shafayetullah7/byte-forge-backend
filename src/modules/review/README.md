# Review module

Product reviews and seller reports. All review HTTP surfaces live here.

## HTTP

| Audience | Routes | Controller |
|----------|--------|------------|
| Buyer | `v1/user/buyer/reviews` | `BuyerReviewsController` |
| Seller | `v1/user/seller/products/:productId/reviews`, `v1/user/seller/reviews/:reviewId/report` | `SellerReviewsController` |
| Public shop | `v1/shops/:slug/reviews` | `PublicShopReviewsController` |
| Public | `v1/reviews/products/:productId`, `v1/reviews/plants/:slug`, `v1/reviews/featured` | `PublicReviewsController` |
| Admin | `v1/admin/reviews` | `AdminReviewsController` |

## Cross-module access

| Consumer | API |
|----------|-----|
| Order | `ReviewQueryService.getReviewStatusesForOrderItems` |

## Module graph

`ReviewModule` → `ShopModule` (one-way). Exports `ReviewQueryService` only.

## Debt

- Review uses set-based cross-domain reads and transaction-bound eligibility checks. Preserve locking and query efficiency; reassess ownership with evidence rather than replacing joins with unnecessary round trips.

## Consistency guarantees

Verified-purchase review creation checks the buyer and order status under the transaction's shared locks. The order-item unique constraint handles concurrent duplicate submissions without leaking a database error. Product and shop rating summaries derive counts and averages from a single grouped query. Featured public reviews must be approved and not removed.

Seller reports are serialized by the review row. Repeated submissions return the existing open report; a new report is allowed after resolution. Reopening a report is rejected if another report from the same seller is already open. Repeated moderation actions preserve the original audit metadata; removal hides a featured review without erasing its feature designation, so restoration can recover it. Only visible approved reviews can be newly featured. Public pagination uses a stable ID tie-breaker. Historical duplicate reports are not automatically deleted.
