/** Match returned variant rows to the display order assigned on insert. */
export function orderInsertedVariants<T extends { displayOrder: number }>(
  rows: T[],
  expectedCount: number,
): T[] {
  const ordered = [...rows].sort((a, b) => a.displayOrder - b.displayOrder);
  if (
    ordered.length !== expectedCount ||
    ordered.some((row, index) => row.displayOrder !== index)
  ) {
    throw new Error('Unexpected variant rows returned from insert');
  }
  return ordered;
}
