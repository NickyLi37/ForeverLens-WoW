/** Compares by value. Storing drops a field that is undefined, so that counts as missing. */
export function same(a: any, b: any): boolean {
  if (a === b) return true
  if (typeof a !== 'object' || typeof b !== 'object' || !a || !b) return false
  if (Array.isArray(a)) return a.length === b.length && a.every((value, i) => same(value, b[i]))
  for (const key in a) if (!same(a[key], b[key])) return false
  for (const key in b) if (a[key] === undefined && b[key] !== undefined) return false
  return true
}
