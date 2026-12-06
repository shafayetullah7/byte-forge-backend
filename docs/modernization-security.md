# Phase 10 — Security and reliability

## 10.1 Authentication and session security

See the Auth module README for admin JWT purpose, session binding, OIDC token validation and compatibility. Refresh rotation and provider interoperability remain outside the implemented scope.

## 10.2 Authorization and resource ownership

Email verification fails closed without an authenticated user. Seller shop context is accepted only when its owner matches the authenticated user, including at the parameter decorator. Shop lifecycle status is intentionally not globally restricted: pending sellers must retain access to verification and draft workflows. Individual operations retain their existing status policies.

Plant creation verifies owner and shop inside the transaction before entitlement, media or product work. The shop row lock serializes concurrent create-time draft-cap checks. Existing status-transition paths are not a universal draft-quota enforcement mechanism. Inventory movement queries constrain both the owning shop and requested variant and count the filtered set. Foreign or missing product/variant queries retain their existing empty-result behavior.

Regression coverage includes guard failure, mismatched shop ownership, and database inventory scoping. Existing commerce, address, review and media ownership tests remain in CI. This is a targeted hardening pass, not a complete authorization certification. Broader endpoint-level matrix and production testing remain for final security verification.
