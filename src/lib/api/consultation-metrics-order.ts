/**
 * Entries of `counts` ordered highest first. Ties keep the order of `order`
 * (the form's option order); values nobody has are skipped.
 */
export function byCountDesc<K extends string>(
  order: readonly K[],
  counts: Map<K, number>
): Array<{ key: K; count: number }> {
  return order
    .filter((k) => counts.has(k))
    .map((key) => ({ key, count: counts.get(key)! }))
    .sort((a, b) => b.count - a.count);
}
