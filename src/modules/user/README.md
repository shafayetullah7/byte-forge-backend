# User module

Profile, buyer addresses, and cross-module user reads. Cross-domain admin user HTTP support is composed in Platform.

## HTTP

| Routes | Controller |
|--------|------------|
| `v1/user/profile` | `UserProfileController` |
| `v1/user/buyer/addresses/*` | `BuyerAddressesController` |
| `v1/admin/users/*` | `AdminUsersController` (Platform module) |

## Cross-module access

| Consumer | API |
|----------|-----|
| `AuthModule` (registration) | `CreateUserCommand`, `UserQueryService.findByUserName` |
| `OrderIntegrationsModule` (checkout) | `UserQueryService.getAddressById` |
| `OrderModule` (admin orders) | `UserQueryService.getUserSummaries` |

Exports `UserQueryService`, `CreateUserCommand`, and `ListAdminUsersQuery`. Platform consumes the user read APIs alongside Order reads; User does not import Order.

## Guards

Do **not** import `*GuardModule` here. All guards are `@Global()` via `AppModule`; use `@UseGuards(...)` on controllers only.
