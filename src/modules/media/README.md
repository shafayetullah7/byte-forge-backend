# Media module

User and admin file uploads (Cloudinary-backed).

## HTTP

| Audience | Routes | Controller |
|----------|--------|------------|
| User | `v1/media` | `MediaController` |
| Admin | `admin/media` | `AdminMediaController` |

## Cross-module access

| Consumer | API |
|----------|-----|
| Shop, catalog and other attachment consumers | `MediaReferenceService` for ownership, existence, reference reads and usage updates |
| Existing content/payment consumers | `MediaRepository` (legacy boundary debt) |

Exports `MediaReferenceService`, `MediaService` and `MediaRepository`. Prefer the reference service for new integration code. Usage mutations and validation take the caller's transaction; preserve lock and ownership semantics.

## Operational recovery

Cloudinary and PostgreSQL do not share a transaction. Uploads compensate a failed database write by deleting the uploaded asset; if compensation also fails, record the logged public ID and investigate the asset in Cloudinary before removal. Deletion holds the media row lock while calling Cloudinary; an external failure rolls back the database deletion. If Cloudinary succeeds but the database commit fails, retry deletion (the provider's `not found` response is treated as success). Do not remove assets merely because an upload is old or the usage count is zero without checking ownership and references. No automated orphan sweeper is installed.

Upload signature checks cover PNG, JPEG, GIF, WebP and PDF only. They do not guarantee safe or fully valid contents; other formats retain declared MIME and size checks.
