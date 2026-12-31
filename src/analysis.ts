import { localName, language, t } from './locale.ts'
import { identifyBoss } from './catalog.ts'
import { abilityName, isMelee } from './abilityNames.ts'
import { actorInk } from './palette.ts'
import { characterName } from './playerNames.ts'
import { memberNumbers } from './memberCodes.ts'
import { guideFor } from './guidebook.ts'
import type { Fight, LogEvent, Actor, Metric, EventKind } from './model.ts'
import { strays } from './model.ts'

export const numeric = new Intl.NumberFormat('zh-CN', { maximumFractionDigits: 0 })
export const fmt = (v: number) => numeric.format(v)
export const pad = (v: number) => String(v).padStart(2, '0')
export function clock(t: number, exact = false) {
  const n = Math.max(0, Math.round(t * 1000))
  return (
    pad(Math.floor(n / 60000)) +
    ':' +
    pad(Math.floor(n / 1000) % 60) +
    (exact ? '.' + String(n % 1000).padStart(3, '0') : '')
  )
}
export const metrics: Metric[] = ['damage', 'heal', 'taken']
// A very short pull is still a real encounter. Keep the zero mark on timelines
// unchanged, and only abbreviate elapsed durations attached to a fight.
export const fightLength = (seconds: number, en = language()) =>
  seconds > 0 && seconds < 1 ? (en ? '<1 s' : '<1 秒') : clock(seconds)
// A report without names has no dates. Its first pull starts on this day, long
// before the game, and dayOf() counts from there.
export const dayOne = Date.UTC(2000, 0, 1)
export function dayOf(started: string, from = 0) {
  if (started > '2020') return started.slice(from, 10)
  const n = (Date.parse(started.slice(0, 10)) - dayOne) / 86400000 + 1
  return language() ? 'Day ' + n : '第 ' + n + ' 天'
}
/** The seconds a failed pull has to last before it is a yardstick for another one. */
export const shortest = 15
/** A pull by mistake: over within seconds, nobody in the group died and nobody was hit, not even on a
 * shield. What the group did to the boss does not make it an attempt. The addon has the same rule
 * (`empty` in Pulls.lua), so that an attempt has the same number there. The record itself stays. */
export function suspectedReset(f: Fight) {
  if (f.result !== 'wipe' || !(f.duration >= 0 && f.duration < shortest)) return false
  const team = new Set(f.actors.filter((a) => a.kind === 'player').map((a) => a.id))
  return !f.events.some((e) => e.t >= 0 && e.t <= f.duration && team.has(e.dst) &&
    (e.kind === 'death' || e.kind === 'absorb' ||
      (e.kind === 'damage' && ((e.amount ?? 0) > 0 || e.extra === '即死'))))
}
/** A boss pull as the counts of a log take it. */
export const isPull = (f: Fight) => f.result !== 'pack' && !suspectedReset(f)

export const labels = { damage: '伤害输出', heal: '有效治疗', taken: '承受伤害' }
export const units = { damage: '秒伤', heal: '秒疗', taken: '每秒承伤' }
/** The share of a damage figure that enemy shields took. Leave it out at zero. */
export const shieldNote = (v: number) =>
  v ? (language() ? 'of which on shields ' : '其中打盾 ') + fmt(v) : ''
/** Falls and some boss abilities, like Phasic Rend, name no source in the log. */
export const noSource = () => t('环境 / 无来源')
export const kinds: Record<EventKind, string> = {
  damage: '伤害',
  heal: '治疗',
  absorb: '吸收',
  cast: '施放',
  start: '读条',
  failed: '施法取消',
  summon: '召唤',
  mana: '回蓝',
  death: '死亡',
  interrupt: '打断',
  dispel: '驱散',
  buff: '增益',
  debuff: '减益',
  remove: '移除',
  resurrect: '复活',
  miss: '未命中',
}
export const results = { kill: '击杀', wipe: '未击杀', partial: '未结束', pack: '小怪' }
export const resultName = (f: Pick<Fight, 'result' | 'inferred'>) =>
  f.inferred ? '击杀（推定）' : results[f.result]
/** A boss goes by one name everywhere, whatever language the client that wrote the log had. */
export function fightName(f: Fight, en = language()) {
  const boss = identifyBoss(f)
  return en ? boss?.nameEn || t(f.name) : boss?.name || f.name
}
export const classes: Record<number, [string, string]> = {
  1482: ['法师', '#3FC7EB'],
  1484: ['德鲁伊', '#FF7C0A'],
  1485: ['猎人', '#AAD372'],
  1486: ['圣骑士', '#F48CBA'],
  1487: ['牧师', '#FFFFFF'],
  1488: ['潜行者', '#FFF468'],
  1489: ['萨满祭司', '#0070DD'],
  1490: ['术士', '#8788EE'],
  1491: ['战士', '#C69B6D'],
}
// Custom monochrome glyphs on both canvas and the member list. 24 x 24.
export const glyphs: Record<number, string> = {
  1482: 'M12 1l4 8 6 2-6 3-4 9-4-9-6-3 6-2z M12 7l-2 4 2 5 2-5z',
  1484: 'M20 2C18 6 1 2 4 16l3 1q3-7 10-10Q10 13 3 22l3-1 3-4Q23 19 20 2',
  1485: 'M3 18Q1 4 17 4L9 13z M6 21l6-5 8-9Q21 23 6 21M2 20l14-14 1-3 6-2-2 6-3 1L4 22z',
  1486: 'M9 2h6l-1 6h3l1-1h4v6h-5l-3-1 1 10H9l1-10-3 1H2V7h4l1 1h3z',
  1487: 'M12 2l3 5-3 5-3-5z M1 5l8 4 2 5v7l-3-2-1-4-4-2-2-4 6 3-5-4z M23 5l-8 4-2 5v7l3-2 1-4 4-2 2-4-6 3 5-4z',
  1488: 'M2 2L8 5l5 8-3 3-5-8z M7 16l9-9 1 2-8 9z M22 2l-3 7-4 4-3-4 4-4z M12 16l3-3 6 7-2 2z M2 20l4-4 2 3-4 3z',
  1489: 'M12 1h8l-6 8h7L6 23l4-10H4z',
  1490: 'M12 1L5 7 2 3l2 11 8 9 8-9 2-11-3 4z M6 9l5 3-1 3-3-2z M18 9l-5 3 1 3 3-2z M10 17l2-2 2 2-2 3z',
  1491: 'M12 2l10 3-1 8q-2 6-9 10-7-4-9-10L2 5z M12 5v14q6-4 6-8l1-4z',
  0: 'M12 2a5 5 0 1 1 0 10 5 5 0 1 1 0-10M3 22q0-8 9-8t9 8z',
  [-1]: 'M1 2l6 5 5-2 5 2 6-5-2 9-2 2v4l-4 1-1 4h-4l-1-4-4-1v-4l-2-2z M6 10l1 4 4 1-1-3z M18 10l-1 4-4 1 1-3z',
}
export function color(a: Actor) {
  if (a.kind === 'boss') return '#ff7267'
  if (a.kind === 'enemy') return '#ff9865'
  return classes[a.spec || 0]?.[1] || '#adaddf'
}
/** Preserve actual class colors on health bars and map markers. Names need
 * contrast against light surfaces and against the dark selected row. */
export function nameColor(a: Actor) {
  return actorInk(a.spec || 0, color(a))
}
export function barColor(a: Actor) {
  return actorInk(a.spec || 0, color(a), true)
}
export function glyph(a: Actor) {
  return glyphs[a.kind === 'boss' || a.kind === 'enemy' ? -1 : a.spec || 0] || glyphs[0]
}
export const sourceless = (e: LogEvent) =>
  !e.src && (e.kind === 'damage' || e.kind === 'miss' || e.kind === 'debuff')
export function playerNames(team: Actor[], hidden: boolean) {
  const names = new Map<string, string>()
  const groups = new Map<string, string[]>()
  if (hidden) {
    for (const [id, n] of memberNumbers(team.map((a) => a.id)))
      names.set(id, language() ? 'Player ' + pad(n) : t('队员 ' + pad(n)))
    return names
  }
  for (const a of team) {
    const label = characterName(a.name)
    const ids = groups.get(label)
    if (ids) ids.push(a.id)
    else groups.set(label, [a.id])
  }
  for (const [label, ids] of groups)
    ids.forEach((id, i) => names.set(id, ids.length === 1 ? label : label + ' #' + (i + 1)))
  return names
}
export function roster(f: Fight, hidden: boolean) {
  const actors = new Map(f.actors.map((a) => [a.id, a]))
  const team = f.actors.filter((a) => a.kind === 'player')
  const names = playerNames(team, hidden)
  for (const a of f.actors) {
    if (a.kind === 'player') continue
    if (a.id.startsWith('Player-')) {
      const other = language() ? 'Other player' : '其他玩家'
      names.set(a.id, hidden ? other : characterName(a.name))
    } else if (a.id === strays) names.set(a.id, t(a.name))
    else if (hidden && (a.kind === 'pet' || a.owner)) {
      names.set(a.id, language() ? 'Pet' : t('召唤物'))
    } else names.set(a.id, localName(a.name))
  }
  const name = (id: string) => names.get(id) || '—'
  const origin = (e: LogEvent) => (sourceless(e) ? noSource() : name(e.src))
  const isBoss = (id: string) => actors.get(id)?.kind === 'boss'
  const deaths = f.events.filter((e) => e.kind === 'death' && actors.get(e.dst)?.kind === 'player')
  const spells = f.events.filter(
    (e) => !e.stackDown && isBoss(e.src) && ['cast', 'start', 'debuff'].includes(e.kind),
  )
  const tools = f.events.filter(
    (e) => e.kind === 'dispel' || e.kind === 'interrupt' || e.kind === 'resurrect',
  )
  // Whoever wrote the log is as good as named. With the names, that is hidden as well.
  const recorder = hidden ? undefined : f.recorder
  return { team, actors, name, origin, deaths, spells, tools, isBoss, hidden, recorder }
}
export type Roster = ReturnType<typeof roster>
/** What leaves the app says 「队员 07」 unless the choice beside the button says otherwise. */
export const exportRoster = (f: Fight, r: Roster, keep: boolean) => (keep ? r : roster(f, true))
// Shadow Word: Death hurts its caster a second later and names no source.
// The same goes for any other spell the victim has just cast himself.
function backlash(f: Fight, e: LogEvent) {
  if (e.spellId === 1309598) return true
  for (let i = atOrBefore(f.events, e.t); i >= 0 && f.events[i].t >= e.t - 1.5; i--) {
    const cast = f.events[i]
    if (cast.kind === 'cast' && cast.src === e.dst && cast.spell === e.spell) return true
  }
  return false
}
// Keep both analysis views on the same definition. A lost stack is not
// another application. Falls are a group of their own.
export function mechanicEvent(f: Fight, r: Roster, e: LogEvent, facet = '') {
  const kind = facet === 'fall' ? 'damage' : facet
  if (
    (kind ? e.kind !== kind : e.kind !== 'damage' && e.kind !== 'debuff') ||
    e.stackDown ||
    r.actors.get(e.dst)?.kind !== 'player' ||
    isMelee(e.spellId, e.spell)
  )
    return false
  const fall = !e.spellId && e.spell === 'Falling'
  if (fall || facet === 'fall') return fall && facet === 'fall'
  const source = r.actors.get(e.src)?.kind
  if (source === 'boss' || source === 'enemy') return true
  // The Wild King's pool records the victim as the source.
  if (e.spellId === 1269532)
    return f.encounter === 3349 && e.kind === 'damage' && e.src === e.dst && e.taken === e.dst
  // From here on only hits count. Their debuffs would list the same hit twice.
  if (e.kind === 'debuff') return false
  // Some abilities on the boss's cards name the victim or a marked member as the source.
  if (guideFor(f.encounter)?.mechanics?.some((m) => m.ids?.includes(e.spellId || 0))) return true
  return (
    source !== 'player' && source !== 'pet' && !e.src.startsWith('Player-') && !backlash(f, e)
  )
}
export const statZero = () => ({ damage: 0, heal: 0, taken: 0 })
export function summarize(f: Fight, start = 0, end = f.duration) {
  const rows = new Map<string, ReturnType<typeof statZero>>()
  const total = statZero()
  for (const e of f.events) {
    if (e.t < start || e.t > end || !e.amount) continue
    for (const m of metrics) {
      const id = e[m]
      if (!id) continue
      const row = rows.get(id) || statZero()
      row[m] += e.amount
      total[m] += e.amount
      rows.set(id, row)
    }
  }
  return { rows, total }
}
export function describe(e: LogEvent, r: Roster, label?: string) {
  if (e.kind === 'death') return r.name(e.dst) + (language() ? ' died' : ' 阵亡')
  return [
    r.origin(e),
    t(kinds[e.kind]),
    label ?? abilityName(e.spell, e.spellId),
    e.extra ? abilityName(e.extra, e.extraId) : '',
    e.dst && r.name(e.dst) !== '—' ? '→ ' + r.name(e.dst) : '',
    e.amount != null ? fmt(e.amount) : '',
  ]
    .filter(Boolean)
    .join(' ')
}
export const atOrBefore = <T extends { t: number }>(points: T[], t: number) => {
  let lo = -1,
    hi = points.length
  while (hi - lo > 1) {
    const m = (lo + hi) >> 1
    if (points[m].t <= t) lo = m
    else hi = m
  }
  return lo
}
