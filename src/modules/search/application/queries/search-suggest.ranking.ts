import { sql, type SQLWrapper } from 'drizzle-orm';

export type SearchSuggestItemType = 'plant' | 'shop';

export type SearchSuggestCandidate = {
  type: SearchSuggestItemType;
  slug: string;
  name: string;
  subtitle?: string;
  image?: { id: string; url: string } | null;
};

/** Escape PostgreSQL LIKE metacharacters; user queries are literal text. */
export function escapeSearchPattern(value: string): string {
  return value.replace(/[\\%_]/g, '\\$&');
}

/** Rank the complete matching result set before applying the global limit. */
export function searchMatchRank(
  query: string,
  name: SQLWrapper,
  slug: SQLWrapper,
) {
  const escaped = escapeSearchPattern(query);
  const prefix = `${escaped}%`;
  const contains = `%${escaped}%`;
  return sql<number>`case
    when trim(${name}) ilike ${prefix} or trim(${slug}) ilike ${prefix} then 0
    when trim(${name}) ilike ${contains} or trim(${slug}) ilike ${contains} then 1
    else 2 end`;
}
