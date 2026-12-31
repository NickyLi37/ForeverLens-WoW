import { isPull } from './analysis.ts'
import { forgetChoices } from './counted.ts'
import type { Fight } from './model.ts'
import { pack, unpack } from './pack.ts'
import type { Book } from './storage.ts'
import { packDecisions, restoreDecisions } from './reviewArchive.ts'
import { resultsOf, type Result } from './results.ts'
import type { PreviousLog } from './sameLog.ts'

// The archive is one object store. Every log has an entry and every fight a value of its own,
// so removing one leaves the rest alone and no string has to hold them all. Unpacked they take
// many times the space, so the start reads the entries and only opens the last evening.
export type SavedLog = {
  file: string
  started: string
  fights: number
  /** How many of them are boss pulls. Entries up to 1.5.0 do not say. */
  bosses?: number
  /** Bytes on disk. */
  size: number
  /** The version that stored it. */
  app: string
  /** Why the log cannot be opened. */
  unread?: 'broken' | 'newer'
} & Pick<Book, 'read' | 'saved'>
type Decisions = ReturnType<typeof packDecisions>
type Entry = Omit<SavedLog, 'unread' | 'read' | 'saved'> & {
  head: Omit<Book, 'fights'>
  review: Decisions
  /** When its last fight began. */
  last?: string
  /** Its position among the logs. The first one sets the clock and speaks for shared pulls. */
  place?: number
}
type Session = { date: string; fight: string }
/** How far each boss pull of a log got, without a name. It is kept for every log that was read,
 * also when the log itself is not saved. `form` changes with what a result holds. */
type Results = Pick<Book, 'file' | 'source'> & { form: 1; pulls: Result[] }
const resultKey = (file: string) => ['result', file]
const everyResult = () => IDBKeyRange.bound(['result'], ['result', []])
const everyLog = () => IDBKeyRange.bound(['log'], ['log', []])
const fightsOf = (file: string) => IDBKeyRange.bound(['fight', file], ['fight', file, []])
// Up to 1.0.2 the whole archive was one value that does not name its version. It goes once its
// logs have entries.
const oldKey = 'latest'
type Old = { schema: 1; books: Book[]; fight: string; date: string; review?: Decisions }
let merged = false
let old: SavedLog | undefined
let index: Entry[] = []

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
const known = (b: Omit<Book, 'fights'>) => b?.project === 18 && b.version === 22
const unread = new Set<string>()
const isNewer = (app: string) => app.localeCompare(__APP_VERSION__, 'en', { numeric: true }) > 0
// A newer version may have left out what this one expects.
export const savedLogs = (): SavedLog[] => [
  ...index.map(({ file, started = '', fights = 0, bosses, size = 0, app = '', head }) => {
    const log = { file, started, fights, bosses, size, app, read: head?.read, saved: head?.saved }
    if (held.has(file) || (known(head) && !unread.has(file))) return log
    return { ...log, unread: isNewer(app) ? ('newer' as const) : ('broken' as const) }
  }),
  ...(old ? [old] : []),
]
const placeOf = ({ place = 0 }: Entry) => place
/** The logs in the order of the archive. The ones that are not in it come last. */
export function inOrder(books: Book[]) {
  const saved = [...index].sort((a, b) => placeOf(a) - placeOf(b)).map((e) => e.file)
  const at = ({ file }: Book) => (saved.includes(file) ? saved.indexOf(file) : saved.length)
  return [...books].sort((a, b) => at(a) - at(b))
}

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
  // The logs that are not open keep their place, and a new one comes after all of them.
  let next = Math.max(-1, ...index.map(placeOf)) + 1
  index = await use('readwrite', async (store) => {
    if (merged) store.delete(oldKey)
    store.put(session, 'session')
    for (const b of books) {
      const { fights, ...head } = b
      const blobs = fresh.get(b)
      const { file } = b
      const before = await answer<Entry | undefined>(store.get(['log', file]))
      let size = 0
      if (blobs) {
        store.delete(fightsOf(file))
        blobs.forEach((blob, i) => {
          size += blob.size
          store.put(blob, ['fight', file, i])
        })
      }
      const entry: Entry = {
        file,
        started: fights[0].started,
        last: fights.at(-1)!.started,
        fights: fights.length,
        bosses: fights.filter(isPull).length,
        size: blobs ? size : before!.size,
        app: blobs ? version : before!.app,
        head,
        review: packDecisions([b]),
        place: before ? placeOf(before) : next++,
      }
      store.put(entry, ['log', file])
      if (blobs) store.put(resultsFrom(b), resultKey(file))
    }
    return answer<Entry[]>(store.getAll(everyLog()))
  })
  books.forEach(hold)
  for (const { fights } of changed) noted.add(fights)
  if (merged) old = undefined
}

const resultsFrom = ({ file, source, fights }: Book): Results => ({
  file,
  source,
  form: 1,
  pulls: resultsOf(fights),
})
// The logs whose results are stored. After clearing everything, an open log stays in this list:
// only what is read from then on is kept again.
const noted = new WeakSet<Fight[]>()
let cleared = 0
/** Keeps the results of logs that were read. A log that goes on replaces its own. */
export async function keepResults(books: Book[]) {
  const fresh = books.filter((b) => !noted.has(b.fights))
  if (!window.lens || !fresh.length) return
  for (const { fights } of fresh) noted.add(fights)
  const round = cleared
  try {
    const lists = fresh.map(resultsFrom)
    await use('readwrite', async (store) => {
      for (const next of lists) {
        const before = await answer<Results | undefined>(store.get(resultKey(next.file)))
        if (round === cleared && JSON.stringify(before) !== JSON.stringify(next))
          store.put(next, resultKey(next.file))
      }
    })
  } catch {
    // A full disk or no archive at all. The next reading tries again.
    for (const { fights } of fresh) noted.delete(fights)
  }
}
/** The kept results by log. */
export async function savedResults(): Promise<Map<string, Result[]>> {
  if (!window.lens) return new Map()
  const all = await use('readonly', (store) => answer<Results[]>(store.getAll(everyResult())))
  return new Map(all.filter((x) => x.form === 1).map(({ file, pulls }) => [file, pulls]))
}

/** Even a closed archive or a log kept only as progress owns its filename. */
export async function previousImports(names: ReadonlySet<string>): Promise<PreviousLog[]> {
  if (!window.lens) return []
  const logs = new Map<string, PreviousLog>(index.map(({ file, head }) => [file, { file, source: head?.source }]))
  // Keep unrelated results on disk. Only an exact match or a numbered copy can
  // own a name needed by this import. An empty progress list reserves nothing.
  await use('readonly', async (store) => {
    const keys = await answer<IDBValidKey[]>(store.getAllKeys(everyResult()))
    await Promise.all(keys.map(async (key) => {
      const file = Array.isArray(key) && key[1]
      if (typeof file !== 'string' || logs.has(file)) return
      if (!names.has(file) && !names.has(file.replace(/ \(\d+\)(?=\.[^.]*$|$)/, ''))) return
      const entry = await answer<Results | undefined>(store.get(key))
      if (entry?.form !== 1 || !Array.isArray(entry.pulls)) logs.set(file, { file })
      else if (entry.pulls.length) logs.set(file, entry)
    }))
  }).catch(() => undefined)
  return [...logs.values()]
}
/** Logs that were saved before there were results. One fight at a time is unpacked for them. */
async function fill(file: string) {
  const entry = index.find((e) => e.file === file)
  if (!entry || !known(entry.head) || unread.has(file)) return
  const pulls: Result[] = []
  const count = entry.bosses === 0 ? 0 : entry.fights
  for (let i = 0; i < count; i++) {
    const blob = await use('readonly', (store) => answer<Blob | undefined>(store.get(['fight', file, i])))
    const f: Fight | undefined = blob && (await first(blob))
    if (!f || !complete(f)) return
    pulls.push(...resultsOf([f]))
    // The page stays quick meanwhile.
    await new Promise((resolve) => setTimeout(resolve, 20))
  }
  await use('readwrite', async (store) => {
    // It may have been removed, saved again or read again in the meantime.
    const still = await answer(store.getKey(['log', file]))
    const newer = await answer(store.getKey(resultKey(file)))
    if (still && !newer) store.put({ file, source: entry.head.source, form: 1, pulls } satisfies Results, resultKey(file))
  })
}
let filling: Promise<void> | undefined
const waiting = new Set<() => void>()
// A damaged log is not unpacked again with every visit to the journal.
const tried = new Set<string>()
async function fillAll() {
  const have = await savedResults()
  const missing = index.filter((e) => e.started && !have.has(e.file) && !tried.has(e.file))
  for (const { file } of missing.sort((a, b) => b.started.localeCompare(a.started))) {
    tried.add(file)
    await fill(file).catch(() => {})
    for (const each of waiting) each()
  }
}
/** Fills in the results of older saved logs, the newest first. `each` hears of every log until
 * the returned function is called. */
export function fillResults(each: () => void) {
  waiting.add(each)
  filling ??= fillAll()
    .catch(() => {})
    .finally(() => (filling = undefined))
  return () => void waiting.delete(each)
}

// What every page reads without asking. One fight without it would stop the whole app.
const complete = (f: Fight) =>
  [f.id, f.file, f.zone, f.name, f.started, f.result].every((x) => typeof x === 'string') &&
  [f.encounter, f.duration, f.size].every(Number.isFinite) &&
  Array.isArray(f.actors) &&
  Array.isArray(f.events)
const usable = (b: Book) => known(b) && b.fights?.length > 0 && b.fights.every(complete)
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
async function open(entry: Entry) {
  try {
    const blobs = await use('readonly', (store) =>
      answer<Blob[]>(store.getAll(fightsOf(entry.file))),
    )
    const fights: Fight[] = await Promise.all(blobs.map(first))
    const book = { ...entry.head, fights }
    if (!usable(book) || fights.length !== entry.fights) throw Error('incomplete')
    restoreDecisions([book], entry.review)
    hold(book)
    return book
  } catch {
    unread.add(entry.file)
  }
}
const opening = new Map<string, ReturnType<typeof open>>()
/** One saved log, unpacked. Without a result the list says why. */
export async function openSaved(file: string) {
  const entry = index.find((e) => e.file === file)
  if (!entry) return
  const job = opening.get(file) ?? open(entry)
  opening.set(file, job)
  return job.finally(() => opening.delete(file))
}

/** As long as the pause that ends an evening on its page. */
const pause = 4 * 3600000
/**
 * The logs by evening, first the one with `fight` and then the newest. The game begins a file
 * with every start, so one evening can fill several.
 */
function evenings(fight = ''): Entry[][] {
  const groups: Entry[][] = []
  let end = -Infinity
  const readable = index.filter((e) => e.started && known(e.head))
  for (const e of readable.sort((a, b) => a.started.localeCompare(b.started))) {
    if (Date.parse(e.started) - end > pause) groups.push([])
    groups.at(-1)!.push(e)
    end = Math.max(end, Date.parse(e.last ?? e.head.recordings?.at(-1)?.to ?? e.started))
  }
  const looked = (group: Entry[]) => group.some((e) => fight.startsWith(e.file + '|'))
  return groups.reverse().sort((a, b) => Number(looked(b)) - Number(looked(a)))
}
export type SavedEvening = { started: string; files: string[] }
/** The evenings with a boss pull, newest first. Entries up to 1.5.0 do not say whether they have one. */
export const savedEvenings = (): SavedEvening[] =>
  evenings()
    .map((group) => group.filter((e) => !unread.has(e.file)))
    .filter((group) => group.some((e) => e.bosses !== 0))
    .map((group) => ({ started: group[0].started, files: group.map((e) => e.file) }))
/** Reads what is saved and opens the last evening. After a failed start it is only listed. */
export async function restore(list: boolean) {
  if (!window.lens) return
  const stored = await use('readonly', async (store) => ({
    latest: await answer<Blob | undefined>(store.get(oldKey)),
    session: await answer<Session | undefined>(store.get('session')),
    entries: await answer<Entry[]>(store.getAll(everyLog())),
  }))
  const { latest } = stored
  let { session } = stored
  index = stored.entries
  if (!latest && !index.length) return
  if (latest)
    old = { file: oldKey, started: '', fights: 0, size: latest.size, app: '1.0.2' }
  let converted: Book[] = [],
    books: Book[] = []
  if (latest && !list)
    try {
      const added = await convert(latest, index)
      converted = added.books
      session = added.session
      // When the disk is full, the old archive stays and is read again next time.
      await write(converted, session, old!.app).catch(() => (books = converted))
    } catch {
      old!.unread = 'broken'
    }
  for (const evening of list ? [] : evenings(session?.fight)) {
    if (books.length) break
    const opened = evening.map((e) => converted.find((b) => b.file === e.file) ?? open(e))
    books = (await Promise.all(opened)).filter((b) => !!b)
  }
  return { books: inOrder(books), fight: session?.fight, date: session?.date, logs: savedLogs() }
}
export async function remember(books: Book[], fight: string, progress?: (done: number) => void) {
  const date = new Date().toLocaleString('zh-CN', { hour12: false })
  await write(books, { date, fight }, undefined, progress)
  return { date, logs: savedLogs() }
}
/** One log, or everything. The results of a log go with it unless `keep` says otherwise. */
export async function forget(file?: string, keep = false) {
  if (file !== undefined && keep && !(await savedResults()).has(file)) await fill(file)
  if (file === undefined) cleared++
  await use('readwrite', async (store) => {
    if (file === undefined) store.clear()
    else if (file === oldKey) store.delete(oldKey)
    else {
      store.delete(['log', file])
      store.delete(fightsOf(file))
      if (!keep) store.delete(resultKey(file))
    }
  })
  index = file === undefined ? [] : index.filter((e) => e.file !== file)
  if (file === undefined) held.clear()
  else held.delete(file)
  if (file === undefined || file === oldKey) old = undefined
  if (file === undefined) forgetChoices()
}
