# Search module (BL-11 / BL-12)

Public navbar typeahead: `GET /api/v1/search/suggest?q=&limit=`.

- Query is trimmed, 2–100 characters; limit is 1–20, default 20.
- Only ACTIVE plants belonging to ACTIVE entitled shops, and ACTIVE entitled shops, are eligible.
- Matches plant slug, translated name/short description, scientific name and common names; shop slug and translated name.
- Search text is literal, not a SQL wildcard pattern.
- Requested locale falls back to English, then the slug for names. Shop subtitles prefer the localized district, then the selected translation's tagline.
- Both candidate sets are combined in one SQL statement. Prefix matches rank before contains, then other matching fields. Names are ordered case-insensitively using PostgreSQL collation, then deterministic type/slug tie-breakers. The global limit is applied after ranking.
- No cache, search engine or migration is required. Contains matching may still scan rows at larger catalog sizes; measure query plans and latency before introducing trigram indexes or another service.
