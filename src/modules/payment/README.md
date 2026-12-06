# Payment module

Platform payment methods catalog and order payment records (COD-first).

## Routes

| Controller | Path |
|------------|------|
| `AdminPaymentMethodsController` | `admin/payment-methods` |
| `PublicPaymentMethodsController` | `v1/payment-methods` |

## Public exports (`PaymentModule`)

| Export | Kind |
|--------|------|
| `ListPaymentMethodsQuery` | Admin list |
| `GetPaymentMethodQuery` | Admin get by id |
| `ListActivePaymentMethodsQuery` | Public active catalog |
| `PaymentQueryService` | Checkout: `resolveActivePaymentMethod` |
| `OrderPaymentService` | Order payment record lifecycle within caller transaction |
| `CreatePaymentMethodCommand` | Admin create |
| `UpdatePaymentMethodCommand` | Admin update |
| `ActivatePaymentMethodCommand` | Admin activate |
| `DeactivatePaymentMethodCommand` | Admin deactivate |

`PaymentMethodRepository` and `PaymentRepository` are module-private.

## Layout

```
controllers/     Admin + public payment methods HTTP
application/     Commands, queries, logo helper
domain/          Payment entity, status policy
mappers/         API response shapes
repositories/    payment-method + payment persistence
```

## Cross-module

Order checkout imports `PaymentQueryService` from `PaymentModule` (`PlaceOrderCommand`).

## Order payment records

Checkout creates a pending payment record for each order in the same database
transaction. COD collection and unpaid cancellation synchronize the order and
payment record atomically; unpaid cancellation uses the existing FAILED status
because there is no separate payment cancellation status. An existing record
must match the order amount, currency, method and prior status. Legacy unpaid
orders acquire records only when transitioning; already-settled legacy payment
history is not fabricated. Online payment processing and provider refunds are
not implemented by this catalog and must not be simulated locally.
