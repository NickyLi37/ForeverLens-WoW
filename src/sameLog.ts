import type { Book } from './storage.ts'
import type { Fight } from './model.ts'
import { resultsOf, type Result } from './results.ts'

/** Compares by value. Storing drops a field that is undefined, so that counts as missing. */
export function same(a: any, b: any): boolean {
  if (a === b) return true
  if (typeof a !== 'object' || typeof b !== 'object' || !a || !b) return false
  if (Array.isArray(a) !== Array.isArray(b)) return false
  if (Array.isArray(a)) return a.length === b.length && a.every((value, i) => same(value, b[i]))
  for (const key in a) if (!same(a[key], b[key])) return false
  for (const key in b) if (a[key] === undefined && b[key] !== undefined) return false
  return true
}

/** Keep the parser's start, encounter and line number when the basename needs a suffix. */
function named(book: Book, file: string): Book {
  if (book.file === file) return book
  const fights = book.fights.map((f) => ({ ...f, file, id: file + f.id.slice(book.file.length) }))
  return { ...book, file, source: book.source ?? book.file, fights }
}

// Only a shared prefix can be an append. A shared boss, filename or start time alone is
// insufficient. A later line can complete the last fight and add fields such as a spec.
function continues(short: Fight[], long: Fight[]) {
  return short.length > 0 && short.length <= long.length && short.every((a, i) => {
    const b = long[i]
    if (a.id !== b.id || (a.recorder && b.recorder && a.recorder !== b.recorder)) return false
    if (a.events.length > b.events.length) return false
    return a.events.every((e, n) => {
      const next = b.events[n]
      return e.t === next.t && e.kind === next.kind && e.src === next.src && e.dst === next.dst &&
        e.spellId === next.spellId && e.amount === next.amount
    })
  })
}

export type PreviousLog = Pick<Book, 'file' | 'source'> & { pulls?: Result[] }
const original = (b: PreviousLog) => b.source ?? b.file

/** Resolve names before folding, moving rulings or saving. An unopened archive reserves its
 * key too. No directory or operating-system path is needed to recognize a second reading. */
export function assignImports(
  books: Book[], batch: Book[], previous: PreviousLog[] = [],
  onDisk: ReadonlyMap<string, number> = new Map(),
) {
  const all = new Map(books.map((b) => [b.file, b]))
  const used = new Set([...all.keys(), ...previous.map((p) => p.file)])
  const requested = new Set(batch.map((b) => b.file))
  function unused(name: string) {
    if (!used.has(name)) return name
    const dot = name.lastIndexOf('.')
    const at = dot > 0 ? dot : name.length
    for (let i = 2; ; i++) {
      const file = name.slice(0, at) + ' (' + i + ')' + name.slice(at)
      if (!used.has(file) && !requested.has(file)) return file
    }
  }
  function place(b: Book) {
    for (const old of all.values()) {
      if (original(old) !== b.file) continue
      const next = named(b, old.file)
      if (same(old.fights, next.fights)) return { ...next, fights: old.fights }
      if (old.lines < next.lines && continues(old.fights, next.fights)) return next
      if (old.lines > next.lines && continues(next.fights, old.fights)) {
        // Opening part of a folder log by hand must leave the rest marked as unread.
        // Otherwise keep the complete copy, including when both arrived together.
        const available = !old.source && !opened.has(old.file) && old.read !== undefined &&
          (onDisk.get(old.file) ?? 0) >= old.read
        return available ? next : old
      }
    }
    // A log can have been removed while keeping its anonymous progress.
    const kept = previous.filter((p) => original(p) === b.file && p.pulls?.length && !all.has(p.file))
    if (kept.length) {
      const pulls = resultsOf(b.fights)
      const prior = kept.find((p) => p.pulls!.every((r, i) => {
        const next = pulls[i]
        if (!next || r.started !== next.started || r.encounter !== next.encounter) return false
        if (r.copy && r.copy !== next.copy) return false
        // A second perspective must not erase the only record of a confirmed kill.
        return r.result !== 'kill' || (next.result === 'kill' && (r.inferred || !next.inferred))
      }))
      if (prior) return named(b, prior.file)
    }
    return named(b, unused(b.file))
  }
  const opened = new Map<string, Book>()
  for (const b of batch) {
    const next = place(b)
    used.add(next.file)
    all.set(next.file, next)
    opened.set(next.file, next)
  }
  return [...opened.values()]
}
