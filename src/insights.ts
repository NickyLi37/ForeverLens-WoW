import { abilityMatch, abilityQuery, isMelee } from './abilityNames.ts'
import { eventTextMatcher } from './playerNames.ts'
import { englishTerm } from './locale.ts'
import { type Roster, kinds, mechanicEvent, noSource, sourceless } from './analysis.ts'
import type { Actor, Fight, LogEvent, Sample } from './model.ts'
import { buffEvidence, teamSupplies, type SupplyBuff } from './supplies.ts'
import { isFlask, isFlaskActivation, supplyName } from './supplyCatalog.ts'
import { regenDuration } from './manaCatalog.ts'

export type InsightMode =
  | 'damage'
  | 'taken'
  | 'heal'
  | 'casts'
  | 'aura'
  | 'mechanic'
  | 'utility'
  | 'life'
export type Group = 'spell' | 'src' | 'dst'
export type InsightQuery = {
  mode: InsightMode
  facet: string
  group: Group
  from: number
  to: number
  src: string
  dst: string
  text: string
  ability?: { name: string; id?: number }
  mergePets: boolean
}
export function defaults(f: Fight, mode: InsightMode = 'damage'): InsightQuery {
  return {
    mode,
    facet: '',
    group: mode === 'life' ? 'dst' : 'spell',
    from: 0,
    to: f.duration,
    src: '',
    dst: '',
    text: '',
    ability: undefined,
    mergePets: true,
  }
}

export const facets: Record<InsightMode, Record<string, string>> = {
  damage: {
    '': '全部伤害',
    boss: '只看首领',
    pet: '召唤物',
    crit: '暴击',
    tick: '周期伤害',
    over: '过杀',
  },
  taken: {
    '': '全部承伤',
    boss: '首领造成',
    melee: '近战',
    ability: '非近战',
    tick: '周期伤害',
    over: '过杀',
  },
  heal: { '': '有效治疗', over: '过量治疗', absorb: '护盾吸收', tick: '周期治疗' },
  casts: { '': '施放成功', start: '开始读条', miss: '未命中' },
  aura: { '': '全部光环', buff: '增益', debuff: '减益' },
  mechanic: { '': '机制命中', damage: '伤害', debuff: '减益', miss: '未命中', fall: '坠落' },
  utility: { '': '全部协作', interrupt: '打断', dispel: '驱散', resurrect: '复活' },
  life: { '': '全体成员', death: '有阵亡', danger: '血量低于 30%' },
}
export const scopeLabel: Record<InsightMode, string> = {
  damage:
    '已扣除过杀，打在敌方护盾上的也算。',
  taken: '成员本人承受的伤害，已扣除过杀与护盾吸收。',
  heal: '对队员及宠物的有效治疗与护盾吸收。',
  casts: '未命中包含多目标与周期跳伤。',
  aura: '≈ 表示缺少施加或移除记录，按开怪、阵亡或结束时间估算。',
  mechanic:
    '首领技能和环境造成的非近战伤害，以及敌方减益。持续伤害每跳计一次，躲不开的也算。',
  utility: '成功的打断、驱散与复活施法。',
  life: '血量与资源占上限的百分比。间隔超过 5 秒断开。',
}

export function parseTime(value: string) {
  const match = /^(?:(\d+):)?(\d+(?:\.\d{1,3})?)$/.exec(value.trim().replace('：', ':'))
  if (!match || (match[1] !== undefined && +match[2] >= 60)) return NaN
  return +(match[1] || 0) * 60 + +match[2]
}
export function showTime(n: number) {
  const ms = Math.round(n * 1000)
  return (
    String(Math.floor(ms / 60000)).padStart(2, '0') +
    ':' +
    String(Math.floor(ms / 1000) % 60).padStart(2, '0') +
    (ms % 1000
      ? '.' +
        String(ms % 1000)
          .padStart(3, '0')
          .replace(/0+$/, '')
      : '')
  )
}

export function resourceTitle(id?: number) {
  const names: Record<number, string> = {
    0: '法力',
    1: '怒气',
    2: '集中值',
    3: '能量',
    4: '连击点',
  }
  return id === undefined ? '资源' : names[id] || '资源 ' + id
}
export function resourcePlot(samples: Sample[], duration: number) {
  const x = (s: Sample) => (s.t / Math.max(0.001, duration)) * 1000
  const y = (value: number, max: number) => 74 - Math.min(1, Math.max(0, value / max)) * 68
  const powerIds = new Set<string>()
  let hp = '',
    power = ''
  const points = samples.map((s, i) => {
    const prev = samples[i - 1]
    const gap = !prev || s.t - prev.t > 5
    const hpY = y(s.hp, s.max),
      xx = x(s)
    hp += (gap ? 'M' : 'L') + xx + ' ' + hpY
    const powerY = s.cap && s.cap > 0 && s.power != null ? y(s.power, s.cap) : undefined
    if (powerY !== undefined) {
      powerIds.add(resourceTitle(s.resource))
      power +=
        (gap || prev.power == null || !prev.cap || prev.resource !== s.resource ? 'M' : 'L') +
        xx +
        ' ' +
        powerY
    }
    return { x: xx, hpY, powerY }
  })
  return { hp, power, points, powerIds: [...powerIds].join(' / ') }
}

type Aura = 'buff' | 'debuff' | 'unknown'
export type Span = {
  first: number
  last: number
  aura: Aura
  missingStart: boolean
  missingEnd: boolean
  updates: number
  /** Stack changes are updates too, but do not extend a timed regeneration proc. */
  renewals?: LogEvent[]
  stacks: number
  changes?: { time: number; stacks: number }[]
  // Keep both real endpoint events even if they fall outside the clipped interval.
  begin: LogEvent
  finish?: LogEvent
  opening?: SupplyBuff
}
// Supply intervals know about pre-pull auras, expiration, death persistence
// and replacements. A snapshot is a boundary for display, never a logged cast.
export function auraOrigin(span: Span, en: boolean) {
  return span.opening ? buffEvidence(span.opening, en) : ''
}
export function auraPeriods(f: Fight): Span[] {
  const result: Span[] = []
  const open = new Map<string, Span>()
  const ended = new Map<string, number>()
  const deaths = new Map<string, number>()
  const known = new Map<string, Map<number, Span[]>>()
  for (const { actor, buffs } of teamSupplies(f)) {
    const managed = new Map<number, Span[]>()
    known.set(actor.id, managed)
    for (const b of buffs) {
      // Keep the event-level, per-caster logic for ordinary combat effects.
      if (
        b.kind !== 'flask' &&
        (b.status !== 'opening' || !['elixir', 'world', 'food', 'tonic', 'scroll'].includes(b.kind))
      )
        continue
      const spans: Span[] = []
      managed.set(b.id, spans)
      for (const { first, last, start, stop } of b.ranges) {
        const begin: LogEvent = start ?? {
          t: first,
          src: b.caster || '',
          dst: actor.id,
          kind: 'buff',
          aura: 'buff',
          spell: supplyName(b.id, false),
          spellId: b.id,
        }
        const stacks = !start ? b.stacks || 1 : 1
        const span: Span = {
          first,
          last,
          begin,
          finish: stop,
          aura: 'buff',
          updates: 0,
          stacks,
          missingStart: start ? !!start.extra : b.origin !== 'snapshot',
          missingEnd: !stop || (stop.kind !== 'remove' && stop.kind !== 'dispel'),
          ...(start ? {} : { opening: b }),
          ...(stacks > 1 ? { changes: [{ time: first, stacks }] } : {}),
        }
        result.push(span)
        spans.push(span)
      }
    }
  }
  for (const e of f.events) {
    if (e.kind === 'death') {
      deaths.set(e.dst, e.t)
      for (const [key, span] of open)
        if (span.begin.dst === e.dst) {
          span.last = e.t
          open.delete(key)
          ended.set(key, e.t)
        }
      continue
    }
    if (e.kind !== 'buff' && e.kind !== 'debuff' && e.kind !== 'remove') continue
    if (e.kind !== 'debuff' && e.aura !== 'debuff' && e.spellId && known.has(e.dst)) {
      const spans = known.get(e.dst)!.get(e.spellId)
      if (spans || isFlask(e.spellId)) {
        if (e.kind === 'buff' && (!isFlask(e.spellId) || isFlaskActivation(e))) {
          const span = spans?.find((s) => s.first <= e.t && e.t < s.last)
          if (span && span.begin !== e) {
            span.updates++
            const n = Number(/^(\d+)\s*层/.exec(e.extra || '')?.[1])
            if (n > 0) {
              span.stacks = Math.max(n, span.stacks)
              ;(span.changes ??= []).push({ time: e.t, stacks: n })
            }
          }
        }
        continue
      }
    }
    const keyFor = (src: string) => JSON.stringify([src, e.dst, e.spellId || e.spell])
    const key = keyFor(e.src)
    let current = open.get(key)
    if (e.kind === 'remove') {
      let activeKey = key
      // The client can omit a caster at either endpoint. Only a unique
      // matching effect can be closed safely. Never merge two known casters.
      if (!current && e.spellId && e.aura && (!e.src || open.has(keyFor('')))) {
        const candidates = [...open].filter(
          ([, span]) =>
            span.begin.dst === e.dst && span.begin.spellId === e.spellId && span.aura === e.aura,
        )
        if (candidates.length > 1) continue
        if (candidates.length === 1 && (!e.src || !candidates[0][1].begin.src)) {
          ;[activeKey, current] = candidates[0]
        }
      }
      if (current) {
        current.last = e.t
        current.missingEnd = false
        current.finish = e
        open.delete(activeKey)
        ended.set(activeKey, e.t)
      } else if (!ended.has(key)) {
        // A buff already present before combat can appear first as a removal.
        const aura = e.aura ?? 'unknown'
        result.push({
          first: deaths.get(e.dst) || 0,
          last: e.t,
          aura,
          missingStart: true,
          missingEnd: false,
          begin: e,
          finish: e,
          updates: 0,
          stacks: 0,
        })
      }
      ended.set(key, e.t)
      continue
    }
    const stacks = /^(\d+)\s*层/.exec(e.extra || '')
    const count = stacks ? +stacks[1] : 1
    if (current) {
      current.updates++
      if (e.kind === 'buff' && e.spellId && regenDuration.has(e.spellId) && !stacks && !e.stackDown)
        (current.renewals ??= []).push(e)
      current.stacks = Math.max(count, current.stacks)
      if (stacks) (current.changes ??= []).push({ time: e.t, stacks: count })
    } else {
      const uncertain = Boolean(stacks || e.extra === '刷新')
      const span: Span = {
        first: uncertain ? Math.max(ended.get(key) || 0, deaths.get(e.dst) || 0) : e.t,
        last: f.duration,
        aura: e.kind,
        missingStart: uncertain,
        missingEnd: true,
        begin: e,
        updates: 0,
        stacks: count,
        changes: stacks ? [{ time: e.t, stacks: count }] : undefined,
      }
      result.push(span)
      open.set(key, span)
    }
  }
  return result.filter((s) => s.last > s.first).sort((a, b) => a.first - b.first || a.last - b.last)
}
export function covered(spans: Span[]) {
  let duration = 0,
    last = 0
  for (const s of spans) {
    duration += Math.max(0, s.last - Math.max(last, s.first))
    last = Math.max(last, s.last)
  }
  return duration
}

function isFriend(a: Actor | undefined, r: Roster) {
  return a?.kind === 'player' || Boolean(a?.owner && r.actors.get(a.owner)?.kind === 'player')
}
function credit(id: string, r: Roster, q: InsightQuery) {
  if (!q.mergePets || q.src === id) return id
  const owner = r.actors.get(id)?.owner
  return owner && r.actors.get(owner)?.kind === 'player' ? owner : id
}
function matchActor(filter: string, id: string, r: Roster) {
  if (!filter) return true
  if (filter === '@none') return !id
  if (filter === '@team') return r.actors.get(id)?.kind === 'player'
  if (filter === '@enemy') return ['boss', 'enemy'].includes(r.actors.get(id)?.kind || '')
  if (filter === '@boss') return r.isBoss(id)
  return filter === id
}
function matchEvent(e: LogEvent, r: Roster, q: InsightQuery, f: Fight) {
  const { mode, facet } = q
  if ((mode === 'damage' || mode === 'taken') && e.extra === '即死') return false
  if (facet === 'tick' && !e.periodic) return false
  if (mode === 'damage')
    return (
      e.damage &&
      (!facet ||
        facet === 'tick' ||
        (facet === 'boss' && r.isBoss(e.dst)) ||
        (facet === 'crit' && e.crit) ||
        (facet === 'over' && e.excess) ||
        (facet === 'pet' && e.src !== e.damage))
    )
  if (mode === 'taken')
    return (
      e.taken &&
      (!facet ||
        facet === 'tick' ||
        (facet === 'boss' && r.isBoss(e.src)) ||
        (facet === 'melee' && isMelee(e.spellId, e.spell)) ||
        (facet === 'ability' && !isMelee(e.spellId, e.spell)) ||
        (facet === 'over' && e.excess))
    )
  if (mode === 'heal')
    return facet === 'absorb'
      ? e.kind === 'absorb' && isFriend(r.actors.get(e.src), r) && isFriend(r.actors.get(e.dst), r)
      : e.heal && (!facet || facet === 'tick' || e.excess)
  if (mode === 'casts') return e.kind === (facet || 'cast')
  if (mode === 'mechanic') return mechanicEvent(f, r, e, facet)
  if (mode === 'utility')
    return (
      isFriend(r.actors.get(e.src), r) &&
      ['dispel', 'resurrect', 'interrupt'].includes(e.kind) &&
      (!facet || facet === e.kind)
    )
  if (mode === 'life')
    return (
      r.actors.get(e.dst)?.kind === 'player' &&
      ['damage', 'heal', 'absorb', 'death', 'resurrect', 'debuff'].includes(e.kind)
    )
  return false
}

export type Line = { e: LogEvent; span?: Span }
export type Totals = {
  value: number
  damage: number
  healing: number
  excess: number
  absorb: number
  shield: number
  crit: number
  periodic: number
  blocked: number
  resisted: number
  largest: number
  deaths: number
  debuffs: number
  hits: number
  sources: Set<string>
  targets: Set<string>
  coverage: number
  approximate: boolean
}
export type Breakdown = Totals & {
  key: string
  title: string
  identity?: string
  spell?: string
  spellId?: number
  lines: Line[]
  lowest?: { t: number; fraction: number }
}
function empty(): Totals {
  return {
    value: 0,
    damage: 0,
    healing: 0,
    excess: 0,
    absorb: 0,
    shield: 0,
    crit: 0,
    periodic: 0,
    blocked: 0,
    resisted: 0,
    largest: 0,
    deaths: 0,
    debuffs: 0,
    hits: 0,
    sources: new Set(),
    targets: new Set(),
    coverage: 0,
    approximate: false,
  }
}
export function amountOf(e: LogEvent, q: InsightQuery) {
  if (q.facet === 'over') return e.excess || 0
  if (q.mode === 'life') return e.kind === 'damage' ? e.amount || 0 : 0
  if (['damage', 'heal', 'taken'].includes(q.mode)) return e.amount || 0
  return 1
}
function aggregate(lines: Line[], r: Roster, q: InsightQuery) {
  const stats = empty()
  const periods: Span[] = []
  for (const { e, span } of lines) {
    const value = amountOf(e, q)
    stats.value += value
    stats.largest = Math.max(value, stats.largest)
    if (e.kind === 'damage') {
      stats.hits++
      stats.damage += e.amount || 0
      stats.shield += e.shield || 0
      stats.blocked += e.blocked || 0
      stats.resisted += e.resisted || 0
    }
    if (e.kind === 'heal') stats.healing += e.amount || 0
    if (e.kind === 'absorb') stats.absorb += e.amount || 0
    if (e.kind === 'death') stats.deaths++
    if (e.kind === 'debuff' && !e.stackDown) stats.debuffs++
    if (e.crit) stats.crit++
    if (e.periodic) stats.periodic += value
    stats.excess += e.excess || 0
    if (e.src) stats.sources.add(credit(e.src, r, q))
    if (e.dst) stats.targets.add(e.dst)
    if (span) {
      periods.push(span)
      if (span.missingEnd || span.missingStart) stats.approximate = true
    }
  }
  if (periods.length) stats.value = stats.coverage = covered(periods)
  return stats
}
export function displayNames(r: Roster) {
  const totals = new Map<string, number>()
  const names = new Map<string, string>()
  const orders = new Map<string, number>()
  for (const a of r.actors.values()) totals.set(r.name(a.id), (totals.get(r.name(a.id)) || 0) + 1)
  for (const a of r.actors.values()) {
    const label = r.name(a.id)
    const index = (orders.get(label) || 0) + 1
    orders.set(label, index)
    names.set(a.id, (totals.get(label) || 0) > 1 ? label + ' #' + index : label)
  }
  return (id: string) => names.get(id) || '未指定'
}

export function analyze(f: Fight, r: Roster, q: InsightQuery, periods?: Span[]) {
  const name = displayNames(r)
  const normalize = (text: string) =>
    text
      .toLowerCase()
      .replace(/(队员|隊員)\s+(\d+)/g, '$1$2')
      .replace(/\s+#(\d+)/g, '#$1')
  const terms = normalize(q.text).trim().split(/\s+/).filter(Boolean)
  const matches = eventTextMatcher(r, terms)
  const rows = new Map<string, Breakdown>()
  const lines: Line[] = []
  function getRow(key: string, title: string, identity?: string) {
    let row = rows.get(key)
    if (!row) {
      row = { ...empty(), key, title, identity, lines: [] }
      rows.set(key, row)
    }
    return row
  }
  if (q.mode === 'life') {
    for (const a of r.team) {
      if (
        !matchActor(q.dst, a.id, r) ||
        !terms.every((term) => matches(normalize(name(a.id)), term))
      )
        continue
      const row = getRow(a.id, name(a.id), a.id)
      for (const s of a.samples)
        if (s.t >= q.from && s.t <= q.to && s.max > 0) {
          if (!row.lowest || s.hp / s.max < row.lowest.fraction)
            row.lowest = { t: s.t, fraction: s.hp / s.max }
        }
    }
    for (const e of f.events)
      if (e.t >= q.from && e.t <= q.to && matchEvent(e, r, q, f)) rows.get(e.dst)?.lines.push({ e })
    for (const row of rows.values()) {
      if (
        (q.facet === 'danger' && (!row.lowest || row.lowest.fraction >= 0.3)) ||
        (q.facet === 'death' && !row.lines.some((l) => l.e.kind === 'death'))
      )
        rows.delete(row.key)
      else for (const line of row.lines) lines.push(line)
    }
    lines.sort((a, b) => a.e.t - b.e.t)
  } else {
    const collect = (e: LogEvent, span?: Span) => {
      if (q.ability && (q.ability.id !== e.spellId || (!e.spellId && q.ability.name !== e.spell)))
        return
      const src = credit(e.src, r, q)
      if (!matchActor(q.src, src, r) || !matchActor(q.dst, e.dst, r)) return
      if (terms.length) {
        const haystack = normalize(
          [
            e.spell,
            e.spellId,
            e.extra,
            kinds[e.kind],
            englishTerm(kinds[e.kind]),
            abilityQuery(e),
            name(src),
            sourceless(e) ? noSource() : name(e.src),
            name(e.dst),
            span?.aura === 'debuff' ? '减益' : span?.aura === 'buff' ? '增益' : '',
          ].join(' '),
        )
        if (
          !terms.every((term) =>
            /^#\d+$/.test(term) ? abilityMatch(e, term) : matches(haystack, term),
          )
        )
          return
      }
      const line: Line = { e, span }
      let row: Breakdown
      if (q.group === 'spell') {
        const key = JSON.stringify([span?.aura, e.spellId || e.spell])
        row = getRow(key, e.spell)
        row.spell = e.spell
        row.spellId = e.spellId
      } else {
        const id = q.group === 'src' ? src : e.dst
        row = getRow(id, q.group === 'src' && sourceless(e) ? noSource() : name(id), id)
      }
      row.lines.push(line)
      lines.push(line)
    }
    if (q.mode === 'aura') {
      for (const span of periods || auraPeriods(f)) {
        if (
          Math.max(span.first, q.from) >= Math.min(span.last, q.to) ||
          (q.facet && q.facet !== span.aura)
        )
          continue
        collect(span.begin, {
          ...span,
          first: Math.max(span.first, q.from),
          last: Math.min(span.last, q.to),
        })
      }
    } else
      for (const e of f.events) {
        if (e.t < q.from || e.t > q.to || !matchEvent(e, r, q, f)) continue
        collect(e)
      }
  }
  for (const row of rows.values()) Object.assign(row, aggregate(row.lines, r, q))
  const sorted = [...rows.values()]
  // List members in roster order. Ordering is only by magnitude for *abilities*.
  if (q.group === 'spell' && q.mode !== 'life')
    sorted.sort((a, b) => b.value - a.value || b.lines.length - a.lines.length)
  else {
    const order = new Map([...r.actors.keys()].map((id, i) => [id, i]))
    sorted.sort((a, b) => (order.get(a.key) ?? Infinity) - (order.get(b.key) ?? Infinity))
  }
  return { rows: sorted, total: aggregate(lines, r, q), lines }
}

// A fixed-width overview lets the user select a window without redrawing its scale.
export function buckets(lines: Line[], q: InsightQuery, duration: number) {
  const step = Math.max(1, Math.ceil(duration / 100))
  const points = Array.from({ length: Math.max(1, Math.ceil(duration / step)) }, (_, i) => ({
    from: i * step,
    to: Math.min(duration, (i + 1) * step),
    value: 0,
    events: 0,
  }))
  const push = (i: number, value: number) => {
    const bin = points[Math.min(points.length - 1, Math.max(i, 0))]
    bin.value += value
    bin.events++
  }
  for (const { e, span } of lines) {
    if (span) {
      // Number of active intervals at the bucket midpoint. No stacking-duration sum.
      for (
        let i = Math.floor(span.first / step);
        i < points.length && points[i].from <= span.last;
        i++
      ) {
        const mid = (points[i].from + points[i].to) / 2
        if (span.first <= mid && span.last > mid) push(i, 1)
      }
    } else push(Math.floor(e.t / step), amountOf(e, q))
  }
  return { step, points, peak: Math.max(...points.map((p) => p.value), 0) }
}
