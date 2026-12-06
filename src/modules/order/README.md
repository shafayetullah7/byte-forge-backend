# Order module

Buyer checkout, buyer/seller/admin order reads, and order lifecycle commands.

## Public exports (`OrderModule`)

| Export | Kind | Purpose |
|--------|------|---------|
| `PlaceOrderCommand` | Command | Checkout: create order group + orders, reserve inventory, clear cart |
| `CancelBuyerOrderCommand` | Command | Buyer cancel |
| `ConfirmDeliveryCommand` | Command | Buyer confirm delivery |
| `CancelSellerOrderCommand` | Command | Seller cancel + inventory release |
| `ShipSellerOrderCommand` | Command | Seller ship + inventory fulfill |
| `UpdateSellerOrderStatusCommand` | Command | Seller status transitions |
| `GetBuyerOrdersQuery` | Query | Paginated buyer orders |
| `GetBuyerOrderStatsQuery` | Query | Buyer order stats |
| `GetOrderGroupQuery` | Query | Buyer order group detail |
| `ListSellerOrdersQuery` | Query | Paginated seller orders |
| `GetSellerOrderQuery` | Query | Seller order detail |
| `GetSellerOrderStatsQuery` | Query | Seller order stats |
| `ListAdminOrdersQuery` | Query | Paginated admin orders |
| `GetAdminOrderQuery` | Query | Admin order detail |
| `GetAdminOrderStatsQuery` | Query | Admin order stats |

`CalculatePriceBreakdownQuery` is internal to checkout controllers (not exported).

## Cross-module dependencies

| Need | Current bridge | Owning domain |
|------|----------------|---------------------|
| Cart reads/writes at checkout | `OrderCartIntegration` → `CartQueryService` / `CartCommandService` | Cart |
| Shipping address | `OrderUserAddressIntegration` | User |
| Payment method catalog | `PaymentQueryService` (`PaymentModule`) | Payment |
| Review status on order items | `OrderReviewIntegration` | Review |
| Inventory reserve/release/fulfill | `InventoryCommandService` | Inventory |
| Admin list buyer names | `UserQueryService.getUserSummaries` | User |
| Order item product name/thumbnail | `CatalogQueryService.getProductSummaries` | Catalog |

Integrations in `libs/integrations/order/` wrap cross-module reads so `OrderModule` does not import other domains' repositories directly.

## Layout

```
controllers/     HTTP (buyer checkout/orders, seller orders, admin orders)
application/       Commands, queries, shared utils
domain/            Order entity, status policy, errors
mappers/           API response shapes
repositories/      Order persistence (owns order schema imports)
```

## Rules

- Services/commands own transactions; repositories accept optional `{ tx }`.
- Prefer repository-owned persistence; existing schema-derived mapping contracts and cross-domain read models are tracked in cleanup evidence.
- Preserve routes and response contracts; review actual OpenAPI differences rather than assuming all historical response shapes are unchanged.

## Checkout retries

New checkout groups use a deterministic UUID derived from the buyer, cart,
selected item IDs (sorted), shipping address, payment method and notes. An
identical retry returns the existing committed group without re-emitting the
placement event or reserving stock again. Shop display names are resolved in
the requested locale at replay time. A changed request is not a replay and must
pass normal cart validation. Existing historical order groups are unaffected.
