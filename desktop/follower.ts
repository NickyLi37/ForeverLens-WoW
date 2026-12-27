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
type Candidate = { file: string; mtime: number; size: number; identity: string }
/** A log in the folder: when it was first there, when it last grew, and what of it is history. */
type Entry = Candidate & { since: number; grown: number; history: number }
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

// WoW names logs MMDDYY_HHMMSS. Coarse modification times can tie when a
// session rolls over at midnight. A plain string sort reverses New Year.
function compareLog(a: Candidate, b: Candidate) {
  if (a.mtime !== b.mtime) return a.mtime - b.mtime
  const timestamp = (name: string) => {
    const match = /-(\d{4})(\d{2})_(\d{6})/.exec(name)
    return match ? match[2] + match[1] + match[3] : ''
  }
  return timestamp(a.file).localeCompare(timestamp(b.file)) || a.file.localeCompare(b.file)
}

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
  constructor(dir: string, chunk = MAX_CHUNK) {
    this.dir = dir
    this.chunk = Math.max(1, Math.min(MAX_CHUNK, chunk))
  }
  /** Goes over to a log the player has picked. */
  follow(file: string) {
    this.wanted = file
  }
  private async scan(now: number) {
    const before = this.logs
    this.logs = new Map(
      (await listLogs(this.dir)).map((log) => {
        const old = before.get(log.file)
        // A date alone says nothing. A copy or a backup can touch a log that is long over.
        const rests = old?.identity === log.identity && old.size === log.size
        return [log.file, {
          ...log,
          since: old?.since ?? now,
          grown: rests ? old.grown : now,
          // What was there before the first look is no news.
          history: old?.history ?? (this.scanned ? 0 : log.size),
        }]
      }),
    )
    this.scanned = true
  }
  private get own() {
    return this.stream && this.logs.get(this.stream.source.file)
  }
  private choose(now: number): Entry | undefined {
    const { own, seen } = this
    let best: Entry | undefined
    for (const log of this.logs.values()) if (!best || compareLog(log, best) > 0) best = log
    const picked = this.logs.get(this.wanted)
    this.wanted = ''
    if (picked) return picked === own ? own : { ...picked, history: picked.size }
    // Once the log being followed is gone, an older one does not take its place.
    if (!own) return best && seen && compareLog(best, seen) < 0 ? undefined : best
    if (!best || best === own || this.stream!.failed) return best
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
        if (!same) before.coldEnd = candidate.size
      } else {
        const old = rewritten ? candidate.size : same ? 0 : history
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
      const info = { ...stream.status(now), ...(other && { other }) }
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
      yield { info: stream.status(0), updates: update ? [update] : [], again }
    }
  } catch (e) {
    const state = (e as NodeJS.ErrnoException)?.code === 'ENOENT' ? 'missing' : 'blocked'
    yield { info: { ...placeholder(state), file }, updates: [], again: false }
  } finally {
    await handle?.close().catch(() => {})
  }
}
