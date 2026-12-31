import { isPull, suspectedReset } from './analysis.ts'
import type { Book } from './storage.ts'
import type { Parsed, Fight } from './model.ts'
import type { Notebook } from './reviewMetrics.ts'
import { carryDecisions } from './reviewArchive.ts'
import type { SavedLog } from './vault.ts'
export type Feed = {
  file: string
  book: Parsed
  fresh: string[]
  reset: boolean
  /** How many bytes of the file had been read by then. */
  read?: number
  /** Read on request from an earlier log, not from the one being followed. */
  history?: true
  /** Written before the followed log was opened, and part of its first reading or of the reading
   * of the other logs of that evening. */
  opening?: true
}
export type LiveInfo = {
  state:
    | 'off'
    | 'starting'
    | 'waiting'
    | 'reading'
    | 'active'
    | 'held'
    | 'settling'
    | 'ready'
    | 'unmade'
    | 'missing'
    | 'blocked'
    | 'invalid'
    | 'newer'
    | 'older'
    | 'headless'
    | 'oversize'
    | 'error'
  file: string
  read: number
  total: number
  lines: number
  advanced: boolean | null
  changed: number
  /** Another log that is being written at the same time. */
  other?: string
  /** This log and the others of the same evening, once this one is read to its end. */
  evening?: LogFile[]
}
export const idle: LiveInfo = {
  state: 'off',
  file: '',
  read: 0,
  total: 0,
  lines: 0,
  advanced: null,
  changed: 0,
}
export type DesktopOptions = {
  directory: string
  enabled: boolean
  /** When the quick review opens by itself: after every boss pull, only after a wipe, or never. */
  pop: 'all' | 'wipe' | 'off'
  follow: boolean
  tray: boolean
  pinned: boolean
  mainKey: string
  briefKey: string
  mainOK: boolean
  briefOK: boolean
  textSize: number
  /** A newer desktop version that the installed addon names, or empty. */
  newVersion: string
  /** `link` names a folder that only points elsewhere. */
  addon:
    | { state: 'missing' | 'unavailable'; version: string; link?: string }
    | { state: 'current'; version: string; updated?: true | 'data' }
    /** `data`: the version is the same, only the guide data in the game folder are other ones. */
    | { state: 'newer' | 'older'; version: string; expectedVersion: string; data?: undefined }
    | { state: 'newer' | 'older'; version: string; expectedVersion: string; data: GuideData; expectedData: GuideData }
    | { state: 'incomplete'; version: string; gaps: string[] }
    | {
        state: 'different'
        version: string
        file?: string
        unreadable?: true
        link?: string
      }
  /** What updates have moved out of AddOns, with its size in bytes. */
  oldAddons: { folders: string[]; size: number }
  /** The name of a settings file that could not be read, until something is set again. */
  keptSettings: string
  /** When the newest error in the local record happened, or empty. */
  lastError: string
  locale: string
}
export type DesktopState = { options: DesktopOptions; info: LiveInfo; generation: number }
export type HostMessage = DesktopState & { compressed?: string }
/** A combat log of the chosen folder. */
export type LogFile = { file: string; size: number; changed: number }
/** Progress and fights of one earlier log. */
export type LogMessage = { info: LiveInfo; compressed?: string }
export type LogRow = LogFile & {
  state: 'new' | 'reading' | 'read' | 'failed'
  followed: boolean
  progress: number
  /** Missing when an older version saved the log and did not count them. */
  bosses?: number
  /** A boss is being fought in it, or its fight is about to appear. */
  engaged: boolean
}
export type ViewTarget = 'summary' | 'battle' | 'review' | 'casts'
export type RaidSection =
  | 'damage'
  | 'heal'
  | 'taken'
  | 'enemies'
  | 'casts'
  | 'mana'
  | 'death'
  | 'interrupt'
  | 'dispel'
  | 'aura'
  | 'supplies'
export type BriefLink = {
  page: ViewTarget
  id: string
  time?: number
  member?: number
  section?: RaidSection
}

// Without its end marker a pull is shown as far as it is known, and may still go on.
const unsettled = (f: Fight) => f.result === 'partial' || !!f.inferred
// Trash has no marker either. Its record can be cut off by the end of what was written so far.
const grew = (f: Fight, last: Fight) =>
  f.duration > last.duration || f.events.length > last.events.length ||
  (f.duration === last.duration && f.events.length === last.events.length &&
    (f.mana?.length ?? -1) > (last.mana?.length ?? -1))
export function combineFiles(books: Book[], updates: Feed[], notebook?: Notebook) {
  const files = new Map(books.map((b) => [b.file, b]))
  let ready: Fight | undefined
  for (const u of updates) {
    if (u.book.project !== 18 || u.book.version !== 22) continue
    const before = files.get(u.file)
    const old = u.reset ? undefined : before
    // A historical reread starts at byte zero. Its partial list must not
    // replace the complete list restored from an archive.
    const prior = old?.emptyResets
    const incoming = u.book.emptyResets
    const emptyResets = prior && prior.length > (incoming?.length ?? 0) ? prior : incoming
    const metadata = emptyResets ? { emptyResets } : {}
    const warnings = [...new Set([...(old?.warnings || []), ...u.book.warnings])]
    // The final batch may contain only a reset or the recording end.
    if (!u.book.fights.length) {
      if (old) files.set(u.file, {
        ...old, ...metadata, warnings, lines: Math.max(old.lines, u.book.lines),
        recordings: u.book.recordings ?? old.recordings, read: u.read ?? old.read,
      })
      continue
    }
    const prev = old?.fights ?? []
    const byId = new Map(prev.map((f) => [f.id, f]))
    const specs = new Map<string, number>()
    for (const f of u.book.fights) {
      const last = byId.get(f.id)
      if (
        (!last || unsettled(last)) &&
        u.fresh.includes(f.id) &&
        (f.result === 'kill' || f.result === 'wipe') &&
        // Nothing opens and nothing is said for a pull that was reset at once.
        !suspectedReset(f) &&
        (!ready || ready.started <= f.started)
      )
        ready = f
      // A late LANDED event can correct the killing blow in place, with
      // exactly the same number of events. Prefer the latest completed
      // snapshot without announcing it as a second kill.
      // An earlier log read again only replaces what has grown since, and leaves the
      // rulings on everything else alone.
      if (
        !last ||
        (u.history
          ? grew(f, last) || (unsettled(last) && !unsettled(f))
          : unsettled(last) || !unsettled(f))
      )
        byId.set(f.id, f)
      for (const a of f.actors) if (a.kind === 'player' && a.spec) specs.set(a.id, a.spec)
    }
    // The first boss often supplies class IDs for trash fights from earlier in
    // the file. Complete only missing fields. Avoid mutating a saved snapshot.
    const fights = Array.from(byId.values(), (f) => {
      if (!specs.size || !f.actors.some((a) => a.kind === 'player' && !a.spec && specs.has(a.id)))
        return f
      return {
        ...f,
        actors: f.actors.map((a) =>
          a.kind === 'player' && !a.spec && specs.has(a.id) ? { ...a, spec: specs.get(a.id) } : a,
        ),
      }
    }).sort((a, b) => a.started.localeCompare(b.started))
    const book: Book = {
      ...u.book,
      ...metadata,
      file: u.file,
      read: u.read ?? before?.read,
      lines: Math.max(old?.lines || 0, u.book.lines),
      fights,
      warnings: warnings.filter(
        (x) => !x.includes('缺少结束标记') || fights.some((f) => f.result === 'partial'),
      ),
    }
    carryDecisions(before, book, notebook)
    files.set(u.file, book)
  }
  const updated = [...files.values()]
  const selected = ready && files.get(ready.file)?.fights.find((f) => f.id === ready?.id)
  return { books: updated, ready: selected }
}

/** The log itself cannot be used, whatever is done about the folder. */
export const unusable = (state: LiveInfo['state']) =>
  ['invalid', 'newer', 'older', 'headless', 'oversize'].includes(state)
export const failed = (state: LiveInfo['state']) =>
  unusable(state) || ['blocked', 'missing', 'error'].includes(state)
/**
 * The logs of the folder and what is known about each. `seen` holds the last state of a log,
 * and `saved` also lists the ones that are not open.
 */
export function logRows(
  logs: LogFile[],
  books: Book[],
  seen: Record<string, LiveInfo>,
  live: LiveInfo,
  saved: SavedLog[] = [],
): LogRow[] {
  return logs.map((log) => {
    const followed = log.file === live.file
    const info = followed ? live : seen[log.file]
    const book = books.find((b) => b.file === log.file)
    const entry = book ? undefined : saved.find((x) => x.file === log.file && !x.unread)
    const kept = book ?? entry
    const size = followed ? Math.max(log.size, live.total) : log.size
    // Nothing follows this log, and it holds more than was read of it.
    const known = info?.total ?? kept?.read
    const more = known === undefined ? log.changed > (kept?.saved ?? Infinity) : size > known
    const grown = !followed && more
    const state =
      info?.state === 'reading'
        ? 'reading'
        : info && failed(info.state)
          ? 'failed'
          : grown || (!info && !kept)
            ? 'new'
            : 'read'
    return {
      ...log,
      size,
      state,
      followed,
      progress: info?.total ? Math.min(0.99, info.read / info.total) : 0,
      bosses: entry
        ? entry.bosses
        : (book?.fights.filter(isPull).length ?? 0),
      engaged: followed && ['active', 'held', 'settling'].includes(live.state),
    }
  })
}
/**
 * The logs that are missing from the numbers of an evening because they could not be read. `files`
 * are the ones its fights come from, and each of these knows the others. A log of another game is
 * no part of it.
 */
export function lostLogs(
  files: Set<string>,
  books: Book[],
  seen: Record<string, LiveInfo>,
): LogFile[] {
  const evening = [...files].flatMap((file) => seen[file]?.evening ?? [])
  return [...new Map(evening.map((log) => [log.file, log])).values()].filter(({ file, size }) => {
    const { state } = seen[file] ?? idle
    // It may have been read to its end before.
    const read = books.find((b) => b.file === file)?.read ?? 0
    return failed(state) && state !== 'invalid' && read < size
  })
}
/** Set when the newest log holds no boss fight, with the next log that is worth reading. */
export function quietLog(rows: LogRow[]): { next?: LogRow } | undefined {
  const i = rows.findIndex((r) => r.state !== 'read' || r.engaged || r.bosses !== 0)
  if (i < 0) return rows.length ? {} : undefined
  return i > 0 && rows[i].state === 'new' ? { next: rows[i] } : undefined
}

export async function decompressFeed(base64: string): Promise<Feed[]> {
  const bytes = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0))
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))
  return await new Response(stream).json()
}
