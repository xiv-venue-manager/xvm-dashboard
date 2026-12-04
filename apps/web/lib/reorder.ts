export interface Ordered {
  id: number
  sort_order: number
}

/**
 * The rows whose sort_order must change to move the one at `index` a step, renumbering the whole
 * list by position. Swapping two sort_order values does nothing when they are equal, and xvm-api
 * can create ties, so the list is numbered 0..n-1 and only the rows that differ are returned.
 */
export function reorderChanges<T extends Ordered>(ordered: T[], index: number, direction: -1 | 1): { id: number; sortOrder: number }[] {
  const target = index + direction
  if (index < 0 || index >= ordered.length || target < 0 || target >= ordered.length) return []
  const next = [...ordered]
  ;[next[index], next[target]] = [next[target], next[index]]
  return next.flatMap((row, position) => (row.sort_order === position ? [] : [{ id: row.id, sortOrder: position }]))
}
