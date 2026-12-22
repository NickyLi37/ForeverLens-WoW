import type { Fight } from './model.ts'
import { roster } from './analysis.ts'
import { reviewFight, type Finding } from './reviewRules.ts'
import {
  canAssign,
  canRule,
  notes,
  type Notebook,
  type Notes,
  type Ruling,
} from './reviewMetrics.ts'

// Only the explicitly saved desktop snapshot has this sidecar. Never attach a
// judgment to a Fight, the AI context, CSV, the imported log or portable HTML.
type Archive = {
  book: number
  pull: number
  fight: string
  rows: { key: string; decision: Ruling }[]
}[]
type Collection = { fights: Fight[] }[]

function fingerprint(i: Finding) {
  const e = i.event
  return JSON.stringify([
    i.kind,
    i.focus,
    e.src,
    e.dst,
    e.kind,
    e.spellId ?? e.spell,
    e.t,
    i.hits.map((h) => [h.t, h.dst, h.spellId ?? h.spell, h.amount]),
    i.deaths.map((d) => [d.t, d.dst]),
  ])
}
function valid(f: Fight, i: Finding, decision?: Ruling): Ruling | undefined {
  if (!decision || !canRule(i)) return
  const assigned =
    canAssign(i) &&
    typeof decision.assigned === 'string' &&
    f.actors.some((a) => a.id === decision.assigned && a.kind === 'player')
      ? decision.assigned
      : undefined
  if (decision.assigned && !assigned) return
  const verdict = decision.verdict
  if (verdict && verdict !== 'confirmed' && verdict !== 'excused' && verdict !== 'check') return
  if (verdict === 'confirmed' && !(canAssign(i) ? assigned : i.focus)) return
  if (!assigned && (!verdict || verdict === 'check')) return
  return { ...(assigned ? { assigned } : {}), ...(verdict ? { verdict } : {}) }
}
export function packDecisions(books: Collection, index: Notebook = notes): Archive {
  const out: Archive = []
  books.forEach((b, book) =>
    b.fights.forEach((f, pull) => {
      const decisions = index.get(f)
      if (!decisions) return
      const { issues } = reviewFight(f, roster(f, true))
      const rows = issues.flatMap((i, n) => {
        const decision = valid(f, i, decisions[n])
        return decision ? [{ key: fingerprint(i), decision }] : []
      })
      if (rows.length) out.push({ book, pull, fight: f.id, rows })
    }),
  )
  return out
}

// A change to review rules must never shift a decision onto a different event.
// Ignore stale or ambiguous matches so that old local snapshots stay readable.
export function restoreDecisions(books: Collection, saved?: Archive, index: Notebook = notes) {
  if (!Array.isArray(saved)) return
  for (const record of saved) {
    if (
      !record ||
      !Number.isInteger(record.book) ||
      !Number.isInteger(record.pull) ||
      !Array.isArray(record.rows)
    )
      continue
    const f = books[record.book]?.fights[record.pull]
    if (!f || f.id !== record.fight) continue
    const { issues } = reviewFight(f, roster(f, true))
    const ids = new Map<string, number>()
    issues.forEach((i, n) => {
      const k = fingerprint(i)
      ids.set(k, ids.has(k) ? -1 : n)
    })
    const next: Notes = {}
    for (const row of record.rows) {
      const n = ids.get(row?.key)
      if (n == null || n < 0) continue
      const rule = valid(f, issues[n], row.decision)
      if (rule) next[n] = rule
    }
    if (Object.keys(next).length) index.set(f, next)
  }
}
// Rulings on pulls that a log read from the start has not reached yet, by fight.
const waiting = new WeakMap<Collection[number], Map<string, Archive>>()
/**
 * Reading a log again makes new fight objects, and rulings hang on the object. Move them
 * to the fight that takes its place, by the same match on events as for a saved report.
 */
export function carryDecisions(
  before: Collection[number] | undefined,
  after: Collection[number],
  index: Notebook = notes,
) {
  if (!before) return
  const kept = new Set(after.fights)
  const rulings = new Map(waiting.get(before))
  for (const f of before.fights)
    if (index.has(f) && !kept.has(f)) rulings.set(f.id, packDecisions([{ fights: [f] }], index))
  for (const f of after.fights) {
    const saved = rulings.get(f.id)
    if (!saved) continue
    rulings.delete(f.id)
    if (!index.has(f)) restoreDecisions([{ fights: [f] }], saved, index)
  }
  if (rulings.size) waiting.set(after, rulings)
}
