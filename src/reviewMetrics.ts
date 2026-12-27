import { candidates, recordOf } from './attempts.ts'
import type { Fight, LogEvent } from './model.ts'
import { fmt, clock, roster, type Roster } from './analysis.ts'
import {
  reviewFight,
  adviceText,
  branded,
  skillName,
  type Finding,
  type Cause,
} from './reviewRules.ts'

export type Verdict = 'check' | 'confirmed' | 'excused'
export type Ruling = { assigned?: string; verdict?: Verdict }
export type Notes = Record<number, Ruling>
export type Notebook = WeakMap<Fight, Notes>
export type ReviewData = ReturnType<typeof reviewFight>
export type Observation = {
  pull: Fight
  index: number
  issue: Finding
  owner?: string
  assigned?: string
  verdict: Verdict
  late: boolean
  contextual: boolean
  key: string
}
export type Totals = {
  count: number
  hits: number
  damage: number
  losses: number
  affected: number
  confirmed: number
}
export type Recurrence = {
  key: string
  rows: Observation[]
  current: Observation[]
  pulls: number
  opportunities?: number
  timeline?: { pull: Fight; rows: Observation[] }[]
  totals: Totals
}
export type MemberCheck = {
  id: string
  current: Observation[]
  records: Observation[]
  totals: Totals
  repeated: Recurrence[]
  skills: Recurrence[]
  attendance: number
  personalDamage: number
  damageTaken: number
}
export type Call = {
  issue: Finding
  rows: Observation[]
  totals: Totals
  key: string
  owners: string[]
  casts?: number
  attempts: number
  first: number
  last: number
}
/** From `late` on hits count as cleanup: half of the group lay dead a moment before. `most` is
 * when it was more than half. */
type PullData = { f: Fight; r: Roster; data: ReviewData; late: number; most: number }
const past = new WeakMap<Fight, PullData>()
/** By record, as the log holds it. */
export const notes: Notebook = new WeakMap()
/** Sends a change event for every ruling. */
export const ruled = new EventTarget()
export const hasRuling = (record: Fight) =>
  Object.values(notes.get(record) ?? {}).some(
    ({ assigned, verdict = 'check' }) => assigned || verdict !== 'check',
  )
export function keyOf(kind: Cause, e: LogEvent) {
  return kind + '|' + (e.spellId || e.spell)
}
export function canAssign(i: Finding) {
  return i.kind === 'interrupt' || i.kind === 'dispel'
}
export function canRule(i: Finding) {
  return canAssign(i) || i.kind === 'position' || i.kind === 'spread'
}
function needsContext(issue: Finding) {
  if (issue.held) return true
  if (issue.kind === 'spread') {
    const debuff = issue.evidence.find((e) => e.kind === 'debuff' && e.dst === issue.focus)
    // Miasma slows its carrier and ticks every 2 s, or 1.5 s in logs from before the
    // hotfix of 16 December 2026. The first two ticks land before anyone can be clear of
    // the group: at 4.0 or 3.0 s after the debuff at the latest, the third at 4.5 s at the earliest.
    if (debuff && issue.event.spellId === 1298630)
      return !issue.hits.some((h) => h.t - debuff.t > 4.2)
    return !debuff
  }
  // A beam can follow its intended target. Dust Field can hit the active tank.
  // Blizzard can overlap a root. A branded tank walks in his own Fel Fire.
  // An assignment or a replay is needed first.
  return (
    issue.kind === 'position' &&
    ([1310753, 21868, 1271394, 1269532, 1269877].includes(issue.event.spellId || 0) ||
      branded(issue))
  )
}
/** When half of the group lay dead in a failed pull, and when more than half did. Whatever comes
 * after `late` is the end of the wipe and not what caused it. */
export function downfall(f: Fight, r: Roster) {
  let half = Infinity,
    most = Infinity
  if (f.result === 'wipe') {
    const dead = new Map<string, number>()
    for (const e of f.events) {
      // A soulstone or Reincarnation leaves no resurrect event. Whoever casts again is back,
      // except for a priest, who heals on for 15 seconds as a spirit.
      if (e.kind === 'cast' && e.t - (dead.get(e.src) ?? e.t) > 15.5) dead.delete(e.src)
      if (r.actors.get(e.dst)?.kind !== 'player') continue
      if (e.kind === 'resurrect') dead.delete(e.dst)
      if (e.kind === 'death') dead.set(e.dst, e.t)
      const share = dead.size > 1 ? dead.size / r.team.length : 0
      if (share >= 0.5) half = Math.min(half, e.t)
      if (share > 0.5) {
        most = e.t
        break
      }
    }
  }
  return { late: half + 0.5, most }
}
function pullData(f: Fight, result?: ReviewData): PullData {
  const entry = past.get(f)
  if (entry && !result) return entry
  const r = roster(f, true)
  const item = { f, r, data: result ?? reviewFight(f, r), ...downfall(f, r) }
  past.set(f, item)
  return item
}
function observation(p: PullData, index: number, rulings: Notes): Observation {
  const issue = p.data.issues[index]
  const note = rulings[index] || {}
  const assigned =
    canAssign(issue) && note.assigned && p.r.actors.get(note.assigned)?.kind === 'player'
      ? note.assigned
      : undefined
  const focus = issue.kind === 'position' || issue.kind === 'spread' ? issue.focus : assigned
  const verdict =
    note.verdict === 'excused'
      ? 'excused'
      : focus && note.verdict === 'confirmed'
        ? 'confirmed'
        : 'check'
  const late = issue.event.t > p.late
  const contextual = needsContext(issue)
  const owner =
    verdict === 'confirmed' || (verdict === 'check' && !late && !contextual && !canAssign(issue))
      ? focus
      : undefined
  return {
    pull: p.f,
    index,
    issue,
    verdict,
    assigned,
    owner,
    late,
    contextual,
    key: keyOf(issue.kind, issue.event),
  }
}
export function measure(rows: Observation[]): Totals {
  const hits = new Set(rows.flatMap((v) => v.issue.hits))
  return {
    count: rows.length,
    hits: hits.size,
    damage: [...hits].reduce((n, h) => n + (h.amount || 0), 0),
    losses: new Set(rows.flatMap((v) => v.issue.deaths)).size,
    affected: new Set(rows.flatMap((v) => v.issue.affected)).size,
    confirmed: rows.filter((v) => v.verdict === 'confirmed').length,
  }
}
function groupBy<T>(items: T[], fn: (row: T) => string) {
  const map = new Map<string, T[]>()
  for (const i of items) {
    const k = fn(i)
    if (!map.has(k)) map.set(k, [])
    map.get(k)!.push(i)
  }
  return map
}
function priorPulls(f: Fight, all: Fight[]) {
  if (f.encounter <= 0 || f.result === 'pack') return [f]
  const before = all.filter(
    (x) =>
      x.encounter === f.encounter &&
      x.difficulty === f.difficulty &&
      x.started <= f.started &&
      x.result !== 'partial' &&
      (!f.mapId || !x.mapId || f.mapId === x.mapId),
  )
  return [f, ...candidates(f, before).list]
}
// Only use a denominator where a hostile ability was visible while the member
// was alive. A cast that never finishes, a debuff, and an assigned kick are
// not comparable to an avoidable hit. An unobserved wave cannot enter the rate.
function seenWhileAlive(p: PullData, member: string, spell: number) {
  if (!spell || p.r.actors.get(member)?.kind !== 'player') return false
  let dead = false
  for (const e of p.f.events) {
    if (e.t > p.late) break
    if (e.dst === member && e.kind === 'death') dead = true
    if (e.dst === member && e.kind === 'resurrect') dead = false
    if (dead || e.spellId !== spell) continue
    if (e.kind !== 'damage' && e.kind !== 'miss' && e.kind !== 'cast') continue
    // As for the records themselves, only a player rules a source out. The log does not
    // mark every one as hostile: Boulder Toss comes from the boulder.
    if (p.r.actors.get(e.src)?.kind !== 'player') return true
  }
  return false
}
function actionPlan(current: Observation[], data: ReviewData) {
  const grouped = groupBy(
    current.filter((x) => x.issue.kind !== 'death'),
    (x) => x.key,
  )
  const calls: Call[] = []
  for (const [key, rows] of grouped) {
    // A call speaks to the whole team, so its advice must not address one member.
    const issue = { ...rows[0].issue, focus: undefined }
    const casts =
      issue.kind === 'interrupt'
        ? data.kicks.flat().filter((c) => keyOf('interrupt', c.start) === key).length
        : undefined
    calls.push({
      key,
      issue,
      rows,
      totals: measure(rows),
      casts,
      owners: [...new Set(rows.flatMap((row) => (row.owner ? [row.owner] : [])))],
      attempts: rows.filter((row) => !!row.issue.attempts?.length).length,
      first: rows[0].issue.event.t,
      last: rows.at(-1)!.issue.event.t,
    })
  }
  return calls.sort(
    (a, b) =>
      b.totals.losses - a.totals.losses ||
      b.totals.affected - a.totals.affected ||
      b.totals.count - a.totals.count ||
      a.first - b.first,
  )
}

// Consider six seconds starting at each observed hit. Deduplicate the original
// log objects so a ground hit noted both individually and in a group burst
// cannot inflate the total. Never extrapolate unlogged health or cooldowns.
export function pressureWindows(rows: Observation[], late = Infinity) {
  const byHit = new Map<LogEvent, Observation>()
  for (const row of rows) {
    if (row.verdict === 'excused' || row.late || row.issue.kind === 'death') continue
    for (const e of row.issue.hits) {
      if (e.kind !== 'damage' || !e.dst || !e.amount || e.amount <= 0 || e.t > late) continue
      if (!byHit.has(e) || row.issue.kind === 'position') byHit.set(e, row)
    }
  }
  const hits = [...byHit.keys()].sort((a, b) => a.t - b.t)
  const deaths = new Set(rows.flatMap((row) => row.issue.deaths))
  const linked = new Map<LogEvent, LogEvent>()
  for (const d of deaths) {
    const previous = [...hits]
      .reverse()
      .find((h) => h.dst === d.dst && h.t <= d.t && h.t >= d.t - 1)
    if (previous && byHit.get(previous)!.issue.deaths.includes(d)) linked.set(previous, d)
  }
  const spans = []
  for (let i = 0; i < hits.length; i++) {
    const first = hits[i].t
    if (i > 0 && first === hits[i - 1].t) continue
    const people = new Set<string>()
    const lost = new Set<LogEvent>()
    const spells = new Map<string, LogEvent>()
    let damage = 0
    for (let j = i; j < hits.length && hits[j].t < first + 6; j++) {
      const h = hits[j]
      people.add(h.dst)
      damage += h.amount || 0
      const d = linked.get(h)
      if (d) lost.add(d)
      spells.set(String(h.spellId || h.spell), h)
    }
    if (people.size >= 2)
      spans.push({
        first,
        damage,
        affected: people.size,
        losses: lost.size,
        spells: [...spells.values()],
      })
  }
  spans.sort(
    (a, b) =>
      b.losses - a.losses || b.affected - a.affected || b.damage - a.damage || a.first - b.first,
  )
  const chosen: typeof spans = []
  for (const w of spans) {
    if (chosen.every((v) => Math.abs(w.first - v.first) >= 6)) chosen.push(w)
    if (chosen.length === 3) break
  }
  return chosen.sort((a, b) => a.first - b.first)
}

export function coaching(f: Fight, all: Fight[], data: ReviewData, notebook: Notebook = notes) {
  const pulls = priorPulls(f, all).map((p) => pullData(p, p === f ? data : undefined))
  const rows = pulls.map((p) => {
    const rulings = notebook.get(recordOf(p.f)) || {}
    return p.data.issues.map((_, index) => observation(p, index, rulings))
  })
  const raw = rows[0]
  const current = raw.filter((x) => x.owner)
  const taken = new Map<string, number>()
  for (const e of f.events)
    if (e.kind === 'damage' && e.amount && e.amount > 0)
      taken.set(e.dst, (taken.get(e.dst) || 0) + e.amount)
  const perMember = groupBy(
    rows.flat().filter((x) => x.owner),
    (x) => x.owner!,
  )
  const members: MemberCheck[] = pulls[0].r.team.map((actor) => {
    const id = actor.id
    const records = perMember.get(id) || []
    const here = records.filter((x) => x.pull === f)
    const skills: Recurrence[] = []
    for (const [key, items] of groupBy(records, (x) => x.key)) {
      const issue = items[0].issue
      const counted = new Set(items.map((x) => x.pull))
      const timeline =
        issue.kind === 'position' && issue.event.spellId
          ? pulls
              .filter((p) => counted.has(p.f) || seenWhileAlive(p, id, issue.event.spellId!))
              .map((p) => ({ pull: p.f, rows: items.filter((x) => x.pull === p.f) }))
              .reverse()
          : undefined
      const current = items.filter((x) => x.pull === f)
      skills.push({
        key,
        rows: items,
        current,
        pulls: counted.size,
        opportunities: timeline?.length,
        timeline,
        totals: measure(current),
      })
    }
    skills.sort(
      (a, b) =>
        Number(!!b.current.length) - Number(!!a.current.length) ||
        b.totals.losses - a.totals.losses ||
        b.pulls - a.pulls ||
        b.current.length - a.current.length,
    )
    return {
      id,
      current: here,
      records,
      skills,
      totals: measure(here),
      damageTaken: taken.get(id) ?? 0,
      personalDamage: [...new Set(here.flatMap((x) => x.issue.hits))].reduce(
        (n, h) => n + (h.dst === id && h.kind === 'damage' ? h.amount || 0 : 0),
        0,
      ),
      repeated: skills.filter((x) => x.current.length && (x.pulls > 1 || x.current.length > 1)),
      attendance: pulls.filter((p) => p.r.actors.get(id)?.kind === 'player').length,
    }
  })
  const team = raw.filter((x) => x.issue.kind !== 'death')
  const plan = actionPlan(team, data)
  const actionable = team.filter(
    (r) => r.verdict !== 'excused' && (!r.late || r.verdict === 'confirmed'),
  )
  return {
    raw,
    plan,
    actions: actionPlan(actionable, data),
    windows: pressureWindows(team, pulls[0].late),
    current,
    members,
    totals: measure(current),
    team: measure(team),
    pulls: pulls.length,
    late: pulls[0].late,
    later: laterFall(data, pulls[0].most),
    excused: raw.filter((x) => x.verdict === 'excused').length,
    repeat: members.filter((m) => m.repeated.length).length,
    involved: members.filter((m) => m.current.length > 0).length,
    unassigned: team.filter((x) => canAssign(x.issue) && !x.owner && x.verdict !== 'excused')
      .length,
  }
}
export type Coaching = ReturnType<typeof coaching>

/** When more than half of the group was down, if the first wave was over more than a minute
 * before. */
function laterFall({ cause }: ReviewData, most: number) {
  const wave = cause?.cluster.at(-1)
  return wave && Number.isFinite(most) && most - wave.death.t > 60 ? most : undefined
}

/** Whom to talk to first: linked deaths, then repeats across pulls, then this pull's records. */
export function byPriority(a: MemberCheck, b: MemberCheck) {
  const pulls = (m: MemberCheck) => Math.max(0, ...m.repeated.map((x) => x.pulls))
  return (
    b.totals.losses - a.totals.losses ||
    pulls(b) - pulls(a) ||
    b.current.length - a.current.length
  )
}
export function frequency(skill: Recurrence, en: boolean) {
  const n = skill.pulls,
    total = skill.opportunities
  if (!total)
    return n + (en ? (n === 1 ? ' pull with records' : ' pulls with records') : ' 场有记录')
  const pct = total < 2 ? '' : ' · ' + Math.round((100 * n) / total) + '%'
  return n + ' / ' + total + (en ? (total === 1 ? ' pull' : ' pulls') : ' 场') + pct
}
export function priority(member: MemberCheck, en: boolean) {
  if (member.totals.losses) return en ? 'Linked loss' : '关联阵亡'
  if (member.repeated.some((x) => x.pulls > 1)) return en ? 'Across pulls' : '跨场重复'
  if (member.repeated.length) return en ? 'Repeated' : '本场重复'
  if (member.current.length)
    return member.totals.confirmed === member.current.length
      ? en
        ? 'Confirmed'
        : '已确认'
      : en
        ? 'Review'
        : '待复核'
  return en ? 'None this pull' : '本场未见'
}
/** Meant for the member it is about, so it speaks to them and names nobody. */
export function reminder(member: MemberCheck, f: Fight, en: boolean) {
  const skill = member.skills[0]
  if (!skill?.current.length) return ''
  const first = skill.current[0].issue
  const times = skill.current
    .slice(0, 4)
    .map((v) => clock(v.issue.event.t))
    .join(' / ')
  const label = skillName(first.event, en)
  const prefix =
    (en ? 'You' : '你') + ' · ' + label + ' · ' + times + (skill.current.length > 4 ? '…' : '')
  const note =
    skill.totals.confirmed === skill.current.length
      ? en
        ? 'Confirmed'
        : '已确认'
      : en
        ? 'Needs review'
        : '待核对'
  const repeat = skill.opportunities && skill.opportunities > 1 ? ' · ' + frequency(skill, en) : ''
  return (
    prefix +
    '\n' +
    note +
    ' · ' +
    skill.current.length +
    (en ? (skill.current.length === 1 ? ' incident this pull' : ' incidents this pull') : ' 次') +
    repeat +
    (skill.totals.damage ? ' · ' + fmt(skill.totals.damage) + (en ? ' damage' : ' 关联伤害') : '') +
    advised(first, f, en)
  )
}
/** The advice on a line of its own, if there is one. */
function advised(issue: Finding, f: Fight, en: boolean) {
  const text = adviceText(issue, f, en)
  return text && '\n' + text
}
export function planLine(call: Call, f: Fight, en: boolean) {
  const { casts, totals, issue } = call
  const title = skillName(issue.event, en) + ' · ' + clock(call.first)
  const impact = casts
    ? totals.count + '/' + casts + (en ? ' missed kicks' : ' 次漏断')
    : totals.count + (en ? (totals.count === 1 ? ' record' : ' records') : ' 条记录')
  return (
    title +
    ' · ' +
    impact +
    ' · ' +
    totals.affected +
    (en ? ' affected' : ' 人受影响') +
    (totals.losses
      ? ' · ' +
        totals.losses +
        (en ? (totals.losses === 1 ? ' linked death' : ' linked deaths') : ' 次关联阵亡')
      : '') +
    advised(issue, f, en)
  )
}
