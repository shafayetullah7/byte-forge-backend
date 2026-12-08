# R2 — OpenAPI reconciliation

Evidence from the full-app HTTP smoke log in [CI 48026343086](https://github.com/shafayetullah7/byte-forge-backend/actions/runs/48026343086), code commit 09c4289546d30b7195af6fd1789de7b942dc0e40: 232 historical operations, 233 current, none removed, GET /health/ready added. The complete comparison log lists 225 changed operations: 217 security, 141 responses, 38 parameters, 31 request bodies (overlap); 60 security-only, 69 with request-field changes. The historical unresolved #/$defs/__schema0 remains. These are review categories, not compatibility judgments.

## First verified source mismatch

Checkout's place-order documentation described detailed orders and an id field, while the actual command returns orderGroupId, orderNumbers, totalAmount and compact order summaries. Both checkout POSTs return the standard success envelope and Nest's default 201 status. Document them using explicit schema-backed response definitions and assert their generated OpenAPI shape in full-app CI. No runtime status or payload change is intended. The price breakdown schema mirrors the actual query result.

The comparator now provides field counts and review groups to help prioritize request and response review. It does not infer breaking changes. R2 remains open: inspect request constraints, successful and error response differences, security documentation and affected client contracts, preserving the historical baseline. No live provider or production data used.
