import type { Fight } from './model.ts'
import { pack, unpack } from './pack.ts'
import type { Book } from './storage.ts'
import { packDecisions, restoreDecisions } from './reviewArchive.ts'

// The archive is one object store. Every log has an entry and every fight a value of its own,
// so removing one leaves the rest alone and no string has to hold them all.
export type SavedLog = {
  file: string
  started: string
  fights: number
  /** Bytes on disk. */
  size: number
  /** The version that stored it. */
  app: string
  /** Why the log could not be read at the start. */
  unread?: 'broken' | 'newer'
}
type Decisions = ReturnType<typeof packDecisions>
type Entry = Omit<SavedLog, 'unread'> & {
  head: Omit<Book, 'fights'>
  review: Decisions
  /** Its position among the open logs. The first one sets the clock and speaks for shared pulls. */
  place?: number
}
type Session = { date: string; fight: string }
const everyLog = () => IDBKeyRange.bound(['log'], ['log', []])
const fightsOf = (file: string) => IDBKeyRange.bound(['fight', file], ['fight', file, []])
// Up to 1.0.2 the whole archive was one value that does not name its version. It goes once its
// logs have entries.
const oldKey = 'latest'
type Old = { schema: 1; books: Book[]; fight: string; date: string; review?: Decisions }
let merged = false
let old: SavedLog | undefined

const answer = <T>(op: IDBRequest<T>) =>
  new Promise<T>((resolve, reject) => {
    op.onsuccess = () => resolve(op.result)
    op.onerror = () => reject(op.error)
  })
/** One transaction: either all of it is stored or nothing changes. */
async function use<T>(mode: IDBTransactionMode, job: (store: IDBObjectStore) => Promise<T>) {
  const op = indexedDB.open('ForeverLens', 1)
  op.onupgradeneeded = () => op.result.createObjectStore('reports')
  const db = await answer(op)
  try {
    const tx = db.transaction('reports', mode)
    const end = new Promise<void>((resolve, reject) => {
      tx.oncomplete = () => resolve()
      tx.onabort = () => reject(tx.error)
    })
    const work = job(tx.objectStore('reports')).catch((e) => {
      // A full disk has already ended it, with the reason in tx.error.
      if (!tx.error) tx.abort()
      throw tx.error ?? e
    })
    return (await Promise.all([work, end]))[0]
  } finally {
    db.close()
  }
}
async function first(blob: Blob) {
  for await (const value of unpack(blob.stream())) return value
}

// What the archive holds of each log. A log that was read again consists of new fights.
const held = new Map<string, { fights: WeakSet<Fight>; count: number; review: string }>()
const reviewOf = (b: Book) => JSON.stringify(packDecisions([b]))
export const isHeld = ({ file, fights }: Book) =>
  held.get(file)?.count === fights.length && fights.every((f) => held.get(file)!.fights.has(f))
const hold = (b: Book) =>
  held.set(b.file, {
    fights: new WeakSet(b.fights),
    count: b.fights.length,
    review: reviewOf(b),
  })
export type Unsaved = { logs: number; rulings: boolean }
/** What would be gone after closing. `imported` holds the logs that were opened by hand. */
export const unsaved = (books: Book[], imported: WeakSet<Fight[]>): Unsaved => ({
  logs: books.filter((b) => imported.has(b.fights) && !isHeld(b)).length,
  rulings: books.some((b) => reviewOf(b) !== (held.get(b.file)?.review ?? '[]')),
})
const unread = new Set<string>()
const isNewer = (app: string) => app.localeCompare(__APP_VERSION__, 'en', { numeric: true }) > 0
// A newer version may have left out what this one expects.
const listed = (entries: Entry[]): SavedLog[] => [
  ...entries.map(({ file, started = '', fights = 0, size = 0, app = '' }) => {
    const log = { file, started, fights, size, app }
    if (!unread.has(file) || held.has(file)) return log
    return { ...log, unread: isNewer(app) ? ('newer' as const) : ('broken' as const) }
  }),
  ...(old ? [old] : []),
]

async function write(
  books: Book[],
  session: Session,
  version = __APP_VERSION__,
  progress = (_done: number) => {},
) {
  const fresh = new Map<Book, Blob[]>()
  const changed = books.filter((b) => !isHeld(b))
  const total = changed.reduce((n, b) => n + b.fights.length, 0)
  let done = 0
  for (const b of changed) {
    const blobs: Blob[] = []
    for (const f of b.fights) {
      blobs.push(await new Response(pack([f])).blob())
      progress(++done / total)
    }
    fresh.set(b, blobs)
  }
  const entries = await use('readwrite', async (store) => {
    if (merged) store.delete(oldKey)
    store.put(session, 'session')
    for (const [place, b] of books.entries()) {
      const { fights, ...head } = b
      const blobs = fresh.get(b)
      const { file } = b
      let size = 0,
        app = version
      if (blobs) {
        store.delete(fightsOf(file))
        blobs.forEach((blob, i) => {
          size += blob.size
          store.put(blob, ['fight', file, i])
        })
      } else ({ size, app } = await answer<Entry>(store.get(['log', file])))
      const entry: Entry = {
        file,
        started: fights[0].started,
        fights: fights.length,
        size,
        app,
        head,
        review: packDecisions([b]),
        place,
      }
      store.put(entry, ['log', file])
    }
    return answer<Entry[]>(store.getAll(everyLog()))
  })
  books.forEach(hold)
  if (merged) old = undefined
  return entries
}

// What every page reads without asking. One fight without it would stop the whole app.
const complete = (f: Fight) =>
  [f.id, f.file, f.zone, f.name, f.started, f.result].every((x) => typeof x === 'string') &&
  [f.encounter, f.duration, f.size].every(Number.isFinite) &&
  Array.isArray(f.actors) &&
  Array.isArray(f.events)
const usable = (b: Book) =>
  b.project === 18 && b.version === 22 && b.fights?.length > 0 && b.fights.every(complete)
/** What an archive of 1.0.2 or earlier adds to the entries. */
async function convert(blob: Blob, entries: Entry[]) {
  const { schema, books, review, ...session }: Old = await first(blob)
  if (schema !== 1 || !books?.length || !books.every(usable)) throw Error('schema')
  restoreDecisions(books, review)
  merged = true
  // Both exist after 1.0.2 was used again in between. A log only grows.
  const count = new Map(entries.map((e) => [e.file, e.fights]))
  const saved = Date.parse(session.date) || undefined
  const added = books.filter((b) => b.fights.length > (count.get(b.file) ?? 0))
  return { session, books: added.map((b) => ({ ...b, saved })) }
}
async function open(entry: Entry, blobs: Blob[]) {
  const fights: Fight[] = await Promise.all(blobs.map(first))
  const book = { ...entry.head, fights }
  if (!usable(book) || fights.length !== entry.fights) throw Error('incomplete')
  restoreDecisions([book], entry.review)
  hold(book)
  return book
}
/** Opens the archive. After a failed start it is only listed. */
export async function restore(list: boolean) {
  if (!window.lens) return
  const stored = await use('readonly', async (store) => {
    const entries = await answer<Entry[]>(store.getAll(everyLog()))
    return {
      latest: await answer<Blob | undefined>(store.get(oldKey)),
      session: await answer<Session | undefined>(store.get('session')),
      entries,
      blobs: await Promise.all(
        entries.map(({ file }) => answer<Blob[]>(store.getAll(fightsOf(file)))),
      ),
    }
  })
  const { latest, blobs } = stored
  let { entries, session } = stored
  if (!latest && !entries.length) return
  const books: Book[] = []
  if (latest)
    old = { file: oldKey, started: '', fights: 0, size: latest.size, app: '1.0.2' }
  if (latest && !list)
    try {
      const added = await convert(latest, entries)
      books.push(...added.books)
      session = added.session
      // When the disk is full, the old archive stays and is read again next time.
      entries = await write(books, session, old!.app).catch(() => entries)
    } catch {
      old!.unread = 'broken'
    }
  const order = stored.entries.map((entry, i) => ({ entry, parts: blobs[i] }))
  order.sort((a, b) => (a.entry.place ?? 0) - (b.entry.place ?? 0))
  for (const { entry, parts } of order) {
    if (list || books.some((b) => b.file === entry.file)) continue
    try {
      books.push(await open(entry, parts))
    } catch {
      unread.add(entry.file)
    }
  }
  return { books, fight: session?.fight, date: session?.date, logs: listed(entries) }
}
export async function remember(books: Book[], fight: string, progress?: (done: number) => void) {
  const date = new Date().toLocaleString('zh-CN', { hour12: false })
  const entries = await write(books, { date, fight }, undefined, progress)
  return { date, logs: listed(entries) }
}
/** One log, or everything. */
export async function forget(file?: string) {
  await use('readwrite', async (store) => {
    if (file === undefined) store.clear()
    else if (file === oldKey) store.delete(oldKey)
    else {
      store.delete(['log', file])
      store.delete(fightsOf(file))
    }
  })
  if (file === undefined) held.clear()
  else held.delete(file)
  if (file === undefined || file === oldKey) old = undefined
}
