import { readdir, lstat, open } from 'node:fs/promises'
import type { FileHandle } from 'node:fs/promises'
import { basename, dirname, join } from 'node:path'
import type { Parsed } from '../src/model.ts'
import { createParser } from '../src/parser.ts'

// This code runs in its own worker. The game never receives data from the
// desktop reader. Follow one log at a time, with no writes to the game folder.
export const logName = /^WoWCombatLog(?:-\d{6}_\d{6})?\.txt$/i
const MAX_CHUNK = 2 * 1024 * 1024
const MAX_LINE = 4000000
const header =
  /^(?:\uFEFF)?\d{1,2}\/\d{1,2}\/\d{4}\s+\d{1,2}:\d\d:\d\d\.\d[\d.+-]*\s+COMBAT_LOG_VERSION,22,(?:[^,\r\n]+,)*PROJECT_ID,18(?:,|$)/
const coldDelay = 1800
// The game writes in blocks. After this long without one, the rest of a fight is held back.
const heldDelay = 20000
// A new log takes over once the one before it has rested. While both keep growing, as with two
// game clients, only a much longer rest ends the first.
const restDelay = 10000
const rivalDelay = 180000
// The game writes lines of this moment. A log that turns up or grows with older ones is being copied
// here. In a raid two lines are hardly ever further apart than this.
const copyDelay = 120000
// As long as the pause that ends an evening in the daily summary.
const pause = 4 * 3600000
const day = 24 * 3600000
type Candidate = {
  file: string
  mtime: number
  size: number
  identity: string
  /** When the game began it, on the clock of this computer. */
  started: number
}
/** What the page has to know of a log to tell whether it is read. */
export type LogFile = { file: string; size: number; changed: number }
/**
 * A log in the folder: when it was first there, when the game last wrote it, what of it is history,
 * and whether somebody is copying it here.
 */
type Entry = Candidate & { since: number; grown: number; history: number; copying: boolean }
export type LogState =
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
export type WatchInfo = {
  state: LogState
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
export type Update = { file: string; book: Parsed; fresh: string[]; reset: boolean }
export type Cycle = { info: WatchInfo; updates: Update[]; again: boolean }
const placeholder = (state: LogState): WatchInfo => ({
  state,
  file: '',
  read: 0,
  total: 0,
  lines: 0,
  advanced: null,
  changed: 0,
})

/** The time in the name of a log, MMDDYY_HHMMSS, as wall time like the times in it. */
function named(file: string) {
  const [, month, date, year, hour, minute, second] =
    /-(\d\d)(\d\d)(\d\d)_(\d\d)(\d\d)(\d\d)\./.exec(file)?.map(Number) ?? []
  return month ? Date.UTC(2000 + year, month - 1, date, hour, minute, second) : undefined
}
const wall = (time: number) => time - new Date(time).getTimezoneOffset() * 60000
/** Only a log without a time in its name has to go by its date. */
const begun = (file: string, mtime: number) => named(file) ?? wall(mtime)

// The newest log is the one that was begun last. Its date on the disk decides only between two
// that began in the same second: a copy or a backup gives an old log the date of today.
const compareLog = (a: Candidate, b: Candidate) =>
  a.started - b.started || a.mtime - b.mtime || a.file.localeCompare(b.file)

async function listLogs(dir: string): Promise<Candidate[]> {
  const entries = await readdir(dir, { withFileTypes: true })
  const names = entries
    .filter((e) => e.isFile() && !e.isSymbolicLink() && logName.test(e.name))
    .map((e) => e.name)
  const found: Candidate[] = []
  // Limit the number of outstanding disk requests, including for a long-lived install.
  for (let i = 0; i < names.length; i += 16) {
    const group = await Promise.all(
      names.slice(i, i + 16).map(async (file) => {
        try {
          const s = await lstat(join(dir, file))
          if (!s.isFile() || s.isSymbolicLink()) return
          return {
            file,
            mtime: s.mtimeMs,
            size: s.size,
            identity: s.dev + ':' + s.ino + ':' + s.birthtimeMs,
            started: begun(file, s.mtimeMs),
          }
        } catch (e) {
          if ((e as NodeJS.ErrnoException).code !== 'ENOENT') throw e
        }
      }),
    )
    for (const a of group) if (a) found.push(a)
  }
  return found
}
// Both have grown since the other was there. A log that ended before the next began has not.
const rivals = (a: Entry, b: Entry) => a.grown > b.since && b.grown > a.since

const isFolder = (path: string) =>
  lstat(path).then((s) => s.isDirectory(), () => false)
/** The game client is there, but it makes its Logs folder only when it first runs. */
const unmade = async (dir: string) =>
  basename(dirname(dir)).toLowerCase() === '_forever_' &&
  !(await isFolder(dir)) &&
  (await isFolder(dirname(dir)))

/** Open a log for reading, never through a link or a file swapped in between. */
async function openLog(dir: string, file: string) {
  const entry = join(dir, file)
  const before = await lstat(entry)
  if (!before.isFile()) throw Error('Expected a regular file')
  const handle = await open(entry, 'r')
  try {
    const stat = await handle.stat()
    if (!stat.isFile() || before.dev !== stat.dev || before.ino !== stat.ino)
      throw Error('File changed while opening')
    const source: Candidate = {
      file,
      size: stat.size,
      mtime: stat.mtimeMs,
      identity: stat.dev + ':' + stat.ino + ':' + stat.birthtimeMs,
      started: begun(file, stat.mtimeMs),
    }
    return { handle, source }
  } catch (e) {
    await handle.close()
    throw e
  }
}

async function slice(file: FileHandle, start: number, n: number) {
  const buffer = Buffer.allocUnsafe(n)
  const { bytesRead } = await file.read(buffer, 0, n, start)
  return buffer.subarray(0, bytesRead)
}

// Behind the milliseconds stands how many hours the clock of the game is ahead of UTC.
const clock =
  /^\uFEFF?(\d{1,2})\/(\d{1,2})\/(\d{4})\s+(\d{1,2}):(\d\d):(\d\d)\.(?:\d{3}([+-]?[\d.]+)\s)?/
function clockOf(line: string) {
  const [, month, date, year, hour, minute, second] = clock.exec(line)?.map(Number) ?? []
  return month ? Date.UTC(year, month - 1, date, hour, minute, second) : undefined
}
/**
 * From when to when a log goes, by its name and its last line. Copying it changes neither. The end
 * of one that cannot be opened now stays unknown.
 */
async function extent(dir: string, log: Candidate) {
  let from = named(log.file)
  let last: string | undefined
  try {
    const { handle, source } = await openLog(dir, log.file)
    try {
      from ??= clockOf((await slice(handle, 0, 64)).toString('utf8'))
      // The last line may be cut off, and a crash can leave zeros after it.
      for (const size of [0x10000, 0x200000]) {
        const at = Math.max(0, source.size - size)
        const lines = (await slice(handle, at, source.size - at)).toString('latin1').split('\n')
        last = lines.reverse().find((line) => clockOf(line) !== undefined) ?? ''
        if (last || !at) break
      }
    } finally {
      await handle.close()
    }
  } catch {
    // What cannot be opened now still has its name.
  }
  from ??= clockOf(last ?? '')
  if (from === undefined) return
  const to = last === undefined ? undefined : Math.max(from, clockOf(last) ?? from)
  const zone = Number(clock.exec(last ?? '')?.[7])
  return { log, from, to, zone }
}
/** Whether a log begins or ends just now. */
async function isNow(dir: string, log: Candidate, now: number, edge: 'from' | 'to') {
  const span = await extent(dir, log)
  const time = span?.[edge]
  if (!span || time === undefined) return false
  // The game may know of a change of the time zone that this program has not heard of.
  const clocks = [wall(now), now + span.zone * 3600000]
  return clocks.some((clock) => Math.abs(clock - time) < copyDelay)
}
/**
 * The logs of one evening, in their order. The game begins a file with every start, so an evening
 * can fill several. As in the daily summary, a pause of more than four hours ends it.
 */
async function eveningOf(dir: string, logs: Candidate[], file: string): Promise<LogFile[]> {
  const sorted = [...logs].sort(compareLog)
  const own = sorted.find((log) => log.file === file)
  if (!own) return []
  const since = sorted.findIndex((log) => log.started >= own.started - 2 * day)
  // A game that is left running for days writes one log all that time.
  const near = sorted.slice(Math.max(0, since - 3)).filter((log) => log.started <= own.started + 2 * day)
  const spans = (await Promise.all(near.map((log) => extent(dir, log)))).filter((span) => !!span)
  let group: typeof spans = []
  let end = -Infinity
  for (const span of spans.sort((a, b) => a.from - b.from)) {
    if (span.from - end > pause) {
      if (group.some(({ log }) => log === own)) break
      group = []
    }
    group.push(span)
    // What cannot be opened ended when it was last written. A copy moves that date, so it counts for
    // no more than a long evening.
    end = Math.max(end, span.from, span.to ?? Math.min(wall(span.log.mtime), span.from + pause))
  }
  return group.some(({ log }) => log === own)
    ? group.map(({ log }) => ({ file: log.file, size: log.size, changed: log.mtime }))
    : []
}

class Stream {
  readonly source: Candidate
  parser: ReturnType<typeof createParser>
  pos = 0
  carry = Buffer.alloc(0)
  boundary = Buffer.alloc(0)
  prefix = Buffer.alloc(0)
  valid = false
  advanced: boolean | null = null
  failed?: LogState
  changed = 0
  coldEnd: number
  // An end marker before opening the app is historical, even if we have to
  // wait for more bytes to know whether a final melee hit belongs to the boss.
  fresh = new Set<string>()
  currentLive = false
  reset: boolean
  sent = false
  sentResets = 0
  constructor(source: Candidate, history: number, reset: boolean) {
    this.source = { ...source }
    this.parser = createParser(source.file, (id) => {
      if (this.currentLive) this.fresh.add(id)
    })
    this.coldEnd = history
    this.reset = reset
  }
  async matches(f: FileHandle, s: Candidate) {
    if (s.identity !== this.source.identity || s.size < this.pos) return false
    if (this.pos === 0) return true
    if (s.size === this.pos && s.mtime === this.source.mtime) return true
    const before = await slice(f, this.pos - this.boundary.length, this.boundary.length)
    if (!before.equals(this.boundary)) return false
    return (await slice(f, 0, this.prefix.length)).equals(this.prefix)
  }
  line(line: string, history: boolean) {
    if (!line) return
    if (!this.valid || /\sCOMBAT_LOG_VERSION,/.test(line)) {
      if (!header.test(line)) {
        const [, version, project] =
          /^[^,]*\sCOMBAT_LOG_VERSION,(\d+),(?:[^,]+,)*PROJECT_ID,(\d+)(?:,|$)/.exec(line) ?? []
        if (project && project !== '18') this.failed = 'invalid'
        else if (+version > 22) this.failed = 'newer'
        else this.failed = +version < 22 ? 'older' : 'headless'
        return
      }
      this.advanced = /(?:^|,)ADVANCED_LOG_ENABLED,1(?:,|$)/.test(line)
      this.valid = true
    }
    this.currentLive = !history
    this.parser.push(line)
  }
  async feed(file: FileHandle, s: Candidate, now: number, budget: number) {
    this.source.size = s.size
    this.source.mtime = s.mtime
    const next = await slice(file, this.pos, Math.min(s.size - this.pos, budget))
    if (!next.length) return
    if (this.prefix.length < 256)
      this.prefix = Buffer.concat([this.prefix, next.subarray(0, 256 - this.prefix.length)])
    this.changed = now
    const raw = this.carry.length ? Buffer.concat([this.carry, next]) : next
    const base = this.pos - this.carry.length
    this.pos += next.length
    // A final solitary newline must not replace the entire boundary sample.
    this.boundary = next.length >= 128
      ? Buffer.from(next.subarray(-128))
      : Buffer.concat([this.boundary.subarray(next.length - 128), next])
    let at = 0,
      end
    while ((end = raw.indexOf(10, at)) !== -1) {
      if (end - at > MAX_LINE) {
        this.failed = 'oversize'
        return
      }
      const line = raw.toString('utf8', at, end > at && raw[end - 1] === 13 ? end - 1 : end)
      this.line(line, base + end < this.coldEnd)
      if (this.failed) return
      at = end + 1
    }
    if (raw.length - at > MAX_LINE) {
      this.failed = 'oversize'
      return
    }
    // Retain bytes instead of text so a split Chinese character is lossless.
    this.carry = Buffer.from(raw.subarray(at))
  }
  /** For how long nothing was written. A log can be old already when it is opened. */
  quiet(now: number) {
    if (this.pos < this.source.size) return 0
    // While the game keeps the file open, its time on disk may lag behind the last line in it.
    const { last } = this.parser.progress()
    const logged = last + new Date(last).getTimezoneOffset() * 60000
    return now - Math.min(this.changed, Math.max(this.source.mtime, logged))
  }
  take(now: number, final = false): Update | undefined {
    if (!this.valid || this.failed) return
    const quiet = this.quiet(now)
    // Non-newline-terminated files are rare. Only accept a structurally complete
    // encounter end with a duration. Never consume a partial data row on timeout.
    if (this.carry.length && (quiet >= coldDelay || final)) {
      const tail = this.carry.toString('utf8').trimEnd()
      if (/\sENCOUNTER_END,\d+,"[^"]+",\d+,\d+,[01],\d+$/.test(tail)) {
        this.line(tail, this.pos <= this.coldEnd)
        this.carry = Buffer.alloc(0)
      }
    }
    // Everything counts as over, but the parser can go on if this log is followed again.
    const book = this.parser.drain(final ? Infinity : quiet)
    // Empty resets are cumulative metadata, never battles. Send new ones once
    // even if no further pull follows, but do not create an empty archive.
    const resets = book.emptyResets?.length ?? 0
    if (!book.fights.length && !(this.sent && (final || resets > this.sentResets))) return
    this.sent = true
    this.sentResets = resets
    const fresh: string[] = []
    for (const f of book.fights) {
      if (f.result !== 'kill' && f.result !== 'wipe') continue
      if (this.fresh.delete(f.id)) fresh.push(f.id)
    }
    const update = { file: this.source.file, book, fresh, reset: this.reset }
    this.reset = false
    return update
  }
  status(now: number): WatchInfo {
    const { lines, pending, open } = this.parser.progress()
    const state =
      this.failed ||
      (this.pos < this.source.size
        ? 'reading'
        : !this.valid
          ? 'waiting'
          : open
            ? this.quiet(now) < heldDelay
              ? 'active'
              : 'held'
            : pending
              ? 'settling'
              : 'ready')
    return {
      state,
      file: this.source.file,
      read: this.pos,
      total: this.source.size,
      lines,
      advanced: this.advanced,
      changed: this.source.mtime,
    }
  }
}

// poll() calls are strictly serialized by the worker. Once a closed fight has
// been emitted, only a kill at the current log timestamp may await a tail fix.
export class LogFollower {
  dir: string
  chunk: number
  stream?: Stream
  private scanned = false
  private seen?: Candidate
  private logs = new Map<string, Entry>()
  /** Logs that were followed before, at the place they were left. None is read twice. */
  private left = new Map<string, Stream>()
  private wanted = ''
  private evening: { of?: Stream; logs: LogFile[] } = { logs: [] }
  constructor(dir: string, chunk = MAX_CHUNK) {
    this.dir = dir
    this.chunk = Math.max(1, Math.min(MAX_CHUNK, chunk))
  }
  /** Goes over to a log the player has picked. */
  follow(file: string) {
    this.wanted = file
  }
  /** Whether a log that is new or has grown is only being copied here. */
  private async isCopy(log: Candidate, old: Entry | undefined, now: number) {
    // The followed one can be a copy if the folder held no other. A line of now ends that.
    if (this.follows(log)) return (!old?.size || old.copying) && !(await isNow(this.dir, log, now, 'to'))
    // The game begins a log now, and later its last line is of now. A copy goes on until its first
    // pause, even if its last lines are of now too.
    return !!old?.copying || !(await isNow(this.dir, log, now, old?.size ? 'to' : 'from'))
  }
  private async scan(now: number) {
    const logs = new Map<string, Entry>()
    for (const log of await listLogs(this.dir)) {
      const old = this.logs.get(log.file)
      // A date alone says nothing. A copy or a backup can touch a log that is long over, and on a
      // Mac that gives it another identity too.
      const rests = old?.size === log.size
      const copied = this.scanned && !rests && (await this.isCopy(log, old, now))
      logs.set(log.file, {
        ...log,
        since: old?.since ?? now,
        grown: rests ? old.grown : copied ? (old?.grown ?? -Infinity) : now,
        // What was there before the first look is no news, and neither is a copy.
        history: copied || !this.scanned ? log.size : (old?.history ?? 0),
        // An empty file does not say yet what it is.
        copying: rests ? old.copying && this.follows(log) : copied && log.size > 0,
      })
    }
    this.logs = logs
    this.scanned = true
  }
  private get own() {
    return this.stream && this.logs.get(this.stream.source.file)
  }
  private follows(log: Candidate) {
    return log.file === this.stream?.source.file
  }
  private choose(now: number): Entry | undefined {
    const { own, seen } = this
    const picked = this.logs.get(this.wanted)
    this.wanted = ''
    if (picked) return picked === own ? own : { ...picked, history: picked.size }
    const logs = [...this.logs.values()]
    if (!own) {
      const newest = logs.sort(compareLog).at(-1)
      // Once the log being followed is gone, an older one does not take its place.
      return newest && seen && compareLog(newest, seen) < 0 ? undefined : newest
    }
    // What was begun later goes on from here, and so does an older one that the game still writes.
    // One that was only copied here waits for a click.
    const best = logs
      .filter((log) => log !== own && log.grown >= log.since)
      .filter((log) => compareLog(log, own) > 0 || log.grown > log.since)
      .sort((a, b) => a.grown - b.grown || compareLog(a, b))
      .at(-1)
    if (!best) return own
    if (this.stream!.failed) return best
    if (rivals(own, best))
      return best.grown - own.grown < rivalDelay ? own : { ...best, history: best.size }
    return best.grown < own.grown || now - own.grown < restDelay ? own : best
  }
  private other(now: number) {
    const { own } = this
    if (!own) return
    const [latest] = [...this.logs.values()]
      .filter((log) => log !== own && rivals(own, log) && now - log.grown < rivalDelay)
      .sort((a, b) => b.grown - a.grown)
    return latest?.file
  }
  private leave(now: number) {
    const { stream } = this
    if (!stream) return
    this.stream = undefined
    this.left.set(stream.source.file, stream)
    // Their parsers know every member and spell. A few are enough to go back to.
    if (this.left.size > 4) this.left.delete(this.left.keys().next().value!)
    return stream.take(now, true)
  }
  async poll(now = Date.now()): Promise<Cycle> {
    const updates: Update[] = []
    const emit = (x?: Update) => {
      if (x) updates.push(x)
    }
    let handle: FileHandle | undefined
    try {
      if (!(await lstat(this.dir)).isDirectory()) throw Error('Expected a local directory')
      const active = this.stream
      let next: Candidate | undefined = active?.source
      let history = 0
      // A log is read to its end before the folder is looked through again.
      if (!active || active.failed || active.pos >= active.source.size || this.wanted) {
        await this.scan(now)
        const chosen = this.choose(now)
        next = chosen
        history = chosen?.history ?? 0
      }
      if (!next) {
        emit(this.leave(now))
        return { info: placeholder('waiting'), updates, again: false }
      }
      const opened = await openLog(this.dir, next.file)
      handle = opened.handle
      const candidate = opened.source
      const { file } = candidate
      const same = active?.source.file === file
      const copying = !!this.logs.get(file)?.copying
      const before = same ? active : this.left.get(file)
      this.left.delete(file)
      if (!same) emit(this.leave(now))
      // A replace/save can change only the middle of a file, preserving
      // both samples. Rebuild an equal-size rewrite as history, without
      // raising a new wipe alert just because a timestamp was touched.
      const rewritten = same && active.source.size === candidate.size &&
        active.source.mtime !== candidate.mtime
      if (before && !rewritten && (await before.matches(handle, candidate))) {
        this.stream = before
        // What was written while another log was followed is no news.
        if (!same || copying) before.coldEnd = candidate.size
      } else {
        const old = rewritten || copying ? candidate.size : same ? 0 : history
        this.stream = new Stream(candidate, old, !!before)
        // A metadata flush can occur inside the short END settling window.
        // Preserve only unannounced IDs from this file, never all history.
        if (rewritten && active.source.identity === candidate.identity)
          this.stream.fresh = new Set(active.fresh)
      }
      this.seen = candidate
      const stream = this.stream
      if (!stream.failed && stream.pos < candidate.size)
        await stream.feed(handle, candidate, now, this.chunk)
      emit(stream.take(now))
      const other = this.other(now)
      const status = stream.status(now)
      if (status.state !== 'reading' && this.evening.of !== stream)
        this.evening = { of: stream, logs: await eveningOf(this.dir, [...this.logs.values()], file) }
      const evening = this.evening.of === stream && this.evening.logs
      const info = { ...status, ...(other && { other }), ...(evening && { evening }) }
      return { info, updates, again: info.state === 'reading' }
    } catch (e) {
      let state: LogState = (e as NodeJS.ErrnoException)?.code === 'ENOENT' ? 'missing' : 'blocked'
      // Re-discover files after a rotation or intermittent access failure.
      if (this.stream) this.stream.source.size = this.stream.pos
      if (state === 'missing' && (await unmade(this.dir))) {
        state = 'unmade'
        // A log that appears once the folder is there is a new one.
        this.scanned = true
      }
      return { info: placeholder(state), updates, again: false }
    } finally {
      await handle?.close().catch(() => {})
    }
  }
}

/** One log from start to end. All of it is history, so none of its fights is announced. */
export async function* readLog(dir: string, file: string, chunk = MAX_CHUNK): AsyncGenerator<Cycle> {
  let handle: FileHandle | undefined
  try {
    if (!logName.test(file)) throw Error('Expected a combat log')
    const opened = await openLog(dir, file)
    handle = opened.handle
    const stream = new Stream(opened.source, opened.source.size, false)
    for (let again = true; again; ) {
      const at = stream.pos
      await stream.feed(handle, opened.source, 0, chunk)
      again = !stream.failed && stream.pos > at && stream.pos < opened.source.size
      // A file that was cut short meanwhile ends where its bytes end.
      if (!again) stream.source.size = stream.pos
      const update = stream.take(0, !again)
      const evening = again ? undefined : await eveningOf(dir, await listLogs(dir), file)
      yield { info: { ...stream.status(0), evening }, updates: update ? [update] : [], again }
    }
  } catch (e) {
    const state = (e as NodeJS.ErrnoException)?.code === 'ENOENT' ? 'missing' : 'blocked'
    yield { info: { ...placeholder(state), file }, updates: [], again: false }
  } finally {
    await handle?.close().catch(() => {})
  }
}
