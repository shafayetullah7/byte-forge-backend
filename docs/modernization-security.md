# Phase 10 — Security and reliability

## 10.1 Authentication and session security

See the Auth module README for admin JWT purpose, session binding, OIDC token validation and compatibility. Refresh rotation and provider interoperability remain outside the implemented scope.

## 10.2 Authorization and resource ownership

Email verification fails closed without an authenticated user. Seller shop context is accepted only when its owner matches the authenticated user, including at the parameter decorator. Shop lifecycle status is intentionally not globally restricted: pending sellers must retain access to verification and draft workflows. Individual operations retain their existing status policies.

Plant creation verifies owner and shop inside the transaction before entitlement, media or product work. The shop row lock serializes concurrent create-time draft-cap checks. Existing status-transition paths are not a universal draft-quota enforcement mechanism. Inventory movement queries constrain both the owning shop and requested variant and count the filtered set. Foreign or missing product/variant queries retain their existing empty-result behavior.

Regression coverage includes guard failure, mismatched shop ownership, and database inventory scoping. Existing commerce, address, review and media ownership tests remain in CI. This is a targeted hardening pass, not a complete authorization certification. Broader endpoint-level matrix and production testing remain for final security verification.

## 10.3 Input validation and injection prevention

The dual-form seller plant PATCH validates status-only and full payloads before executing commands, while preserving the explicit stock-field rejection. Full updates no longer apply a creation-only DRAFT default; omitted thumbnail and status retain existing values. Unknown fields are stripped by Zod. Duplicate existing variant IDs and oversized input fields are rejected. Pagination, article excerpts/bodies and campaign descriptions have explicit bounds. Shop social links accept only HTTP(S). These input bounds do not replace safe frontend rendering of article content; no HTML sanitizer is introduced.

Gemini image downloads are limited to the existing Cloudinary HTTPS delivery origin (`res.cloudinary.com`) with redirects disabled. Byte limits are enforced during streaming, not only after allocating the entire response. Deployments using custom media CDN domains would need an explicit trusted-origin configuration. No live provider requests were made. This is targeted validation hardening; a complete repository-wide SQL construction and frontend rendering audit is not claimed.
