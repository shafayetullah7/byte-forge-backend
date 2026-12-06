# Historical Phase 5 OpenAPI baseline

`phase5-openapi.zip` is the original runtime-generated OpenAPI artifact from GitHub Actions run 47514726653, artifact 15930563552. It contains exactly one file, `backend-openapi.json` (541187 bytes). This is historical evidence, not a newly approved contract.

- Archive SHA-256: `e3a187d317de38e976b6f04fd29ddc2910720599daaf850f32d962c3b55bbe86`
- Extracted JSON SHA-256: `3c50293ab1936ca45d4e2c59831aa2b7e4f52b5cb9f3b786885ce843993a3680`
- Git blob SHA-1 (archive): `c47cc83b0836e2d5d7155e89e156cdac0fb30ca6`

CI validates the extracted document's hash and uses the existing structural comparison script. It fails on removed operations and unresolved candidate references; schema changes are reported for review. The historical document contains an unresolved reference, `#/$defs/__schema0`, which is intentionally preserved. Do not edit the archive or silently change the checksum to accept a regression. If a subsequent reviewed release needs a new contract baseline, add it separately with provenance and explicit compatibility approval.
