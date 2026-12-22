import type { Book } from './storage.ts'
import type { Parsed, Fight } from './model.ts'
import type { Notebook } from './reviewMetrics.ts'
import { carryDecisions } from './reviewArchive.ts'
export type Feed = { file: string; book: Parsed; fresh: string[]; reset: boolean }
export type LiveInfo = {
  state:
    | 'off'
    | 'starting'
    | 'waiting'
    | 'reading'
    | 'active'
    | 'settling'
    | 'ready'
    | 'missing'
    | 'blocked'
    | 'invalid'
    | 'oversize'
    | 'error'
  file: string
  read: number
  total: number
  lines: number
  advanced: boolean | null
  changed: number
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
  autoPop: boolean
  follow: boolean
  tray: boolean
  pinned: boolean
  mainKey: string
  briefKey: string
  mainOK: boolean
  briefOK: boolean
  addon:
    | { state: 'missing' | 'unavailable'; version: string }
    | { state: 'current'; version: string; edition?: 'store'; backup?: string }
    | { state: 'newer'; version: string; expectedVersion: string }
    | { state: 'older'; version: string; expectedVersion: string; edition?: 'store' }
    | {
        state: 'different'
        version: string
        file?: string
        mixed?: true
        unreadable?: true
      }
  locale: string
}
export type DesktopState = { options: DesktopOptions; info: LiveInfo; generation: number }
export type HostMessage = DesktopState & { compressed?: string }
export type ViewTarget = 'summary' | 'battle' | 'review'
export type RaidSection =
  | 'damage'
  | 'heal'
  | 'taken'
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

export function combineFiles(books: Book[], updates: Feed[], notebook?: Notebook) {
  const files = new Map(books.map((b) => [b.file, b]))
  let ready: Fight | undefined
  for (const u of updates) {
    if (u.book.project !== 18 || u.book.version !== 22 || !u.book.fights.length) continue
    const before = files.get(u.file)
    const old = u.reset ? undefined : before
    const prev = old?.fights ?? []
    const byId = new Map(prev.map((f) => [f.id, f]))
    const specs = new Map<string, number>()
    for (const f of u.book.fights) {
      const last = byId.get(f.id)
      if (
        (!last || last.result === 'partial') &&
        u.fresh.includes(f.id) &&
        (f.result === 'kill' || f.result === 'wipe') &&
        (!ready || ready.started <= f.started)
      )
        ready = f
      // A late LANDED event can correct the killing blow in place, with
      // exactly the same number of events. Prefer the latest completed
      // snapshot without announcing it as a second kill.
      if (!last || last.result === 'partial' || f.result !== 'partial') byId.set(f.id, f)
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
      file: u.file,
      lines: Math.max(old?.lines || 0, u.book.lines),
      fights,
      warnings: [...new Set([...(old?.warnings || []), ...u.book.warnings])].filter(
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

export async function decompressFeed(base64: string): Promise<Feed[]> {
  const bytes = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0))
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))
  return await new Response(stream).json()
}
