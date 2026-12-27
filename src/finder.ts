import { abilityMatch, abilityName, abilityQuery } from './abilityNames.ts'
import { englishTerm, t } from './locale.ts'
import { eventTextMatcher } from './playerNames.ts'
import { kinds } from './analysis.ts'
import { manaEvents } from './mana.ts'
import type { Fight, LogEvent } from './model.ts'
import { describe, type Roster } from './analysis.ts'
export type Query = {
  src?: string
  dst?: string
  credit?: string
  who?: string
  kind?: string
  spell?: string
  from?: number
  to?: number
  amount?: number
  mode?: string
  free?: string
}
const manaCache = new WeakMap<Fight, LogEvent[]>()
export function manaAsEvents(f: Fight): LogEvent[] {
  const cached = manaCache.get(f)
  if (cached) return cached
  const list: LogEvent[] = Array.from(manaEvents(f), (m) => ({
    t: m.t,
    kind: 'mana',
    src: m.src,
    dst: m.dst,
    spell: m.spell,
    spellId: m.spellId,
    amount: m.amount,
    ...(m.waste ? { excess: m.waste } : {}),
    ...(m.periodic ? { periodic: true } : {}),
  }))
  manaCache.set(f, list)
  return list
}

function allEvents(f: Fight, includeMana: boolean): LogEvent[] {
  if (!includeMana || !f.mana?.length) return f.events
  const mana = manaAsEvents(f)
  if (!f.events.length) return mana
  const out: LogEvent[] = []
  let i = 0,
    j = 0
  while (i < f.events.length && j < mana.length) {
    if (f.events[i].t <= mana[j].t) out.push(f.events[i++])
    else out.push(mana[j++])
  }
  while (i < f.events.length) out.push(f.events[i++])
  while (j < mana.length) out.push(mana[j++])
  return out
}

export function findEvents(f: Fight, r: Roster, q: Query) {
  const tokens = q.free?.trim().toLowerCase().split(/\s+/).filter(Boolean) || []
  const matches = eventTextMatcher(r, tokens)
  const match = q.spell?.trim().toLowerCase()
  const deaths = r.deaths
  const source =
    q.kind === 'mana'
      ? manaAsEvents(f)
      : allEvents(f, !q.kind || q.kind === 'all')
  const selected = source.filter((e) => {
    if (e.t < (q.from ?? 0) || e.t > (q.to ?? Infinity) || (e.amount ?? 0) < (q.amount || 0))
      return false
    // '@none' finds events the log names no source for, as it does in the breakdown.
    if ((q.src && q.src !== (e.src || '@none')) || (q.dst && q.dst !== e.dst)) return false
    if (
      q.credit &&
      (q.kind === 'taken'
        ? e.taken !== q.credit
        : q.kind === 'heal' || q.kind === 'over'
          ? e.heal !== q.credit
          : q.kind === 'out'
            ? e.damage !== q.credit
            : q.kind === 'mana'
              ? e.dst !== q.credit
              : ![e.damage, e.heal, e.taken, e.kind === 'mana' ? e.dst : r.actors.get(e.src)?.owner || e.src].includes(q.credit))
    )
      return false
    if (q.who && ![e.src, e.dst, e.damage, e.taken, e.heal].includes(q.who)) return false
    if (match && !abilityMatch(e, match)) return false
    switch (q.kind) {
      case 'boss':
        if (e.stackDown || !r.isBoss(e.src) || !['start', 'cast', 'debuff'].includes(e.kind))
          return false
        break
      case 'critical':
        if (!['interrupt', 'dispel', 'resurrect'].includes(e.kind)) return false
        break
      case 'taken':
        if (!e.taken) return false
        break
      case 'out':
        if (!e.damage) return false
        break
      case 'last':
        if (!deaths.some((d) => e.dst === d.dst && e.t >= d.t - 8 && e.t <= d.t)) return false
        break
      case 'over':
        if (e.kind !== 'heal' || !e.excess) return false
        break
      case 'all':
      case undefined:
      case '':
        break
      default:
        if (e.kind !== q.kind) return false
    }
    if (
      (q.mode === 'crit' && !e.crit) ||
      (q.mode === 'dot' && !e.periodic) ||
      (q.mode === 'direct' && (e.periodic || !['damage', 'heal', 'mana'].includes(e.kind)))
    )
      return false
    if (tokens.length) {
      const text = [
        describe(e, r),
        englishTerm(kinds[e.kind]),
        abilityQuery(e),
        e.crit ? '暴击 crit' : '',
        e.periodic ? '周期 periodic' : '',
        e.taken ? '承伤 taken' : '',
        r.isBoss(e.src) ? '首领 boss' : '',
      ]
        .join(' ')
        .toLowerCase()
      if (
        !tokens.every((word) => (/^#\d+$/.test(word) ? abilityMatch(e, word) : matches(text, word)))
      )
        return false
    }
    return true
  })
  return selected
}
export function near(f: Fight, event: LogEvent, seconds = 2) {
  return allEvents(f, true).filter(
    (e) =>
      Math.abs(e.t - event.t) <= seconds &&
      (e === event ||
        (!!event.dst && [e.src, e.dst].includes(event.dst)) ||
        (!!event.src && [e.src, e.dst].includes(event.src))),
  )
}
export function csvCell(value: string | number | undefined) {
  const s = String(value ?? '')
  return (
    '"' +
    (typeof value === 'string' && /^[\s\0-\x1f\u200b-\u200f\u202a-\u202e]*[=+@＝＋＠－-]/.test(s)
      ? "'"
      : '') +
    s.replaceAll('"', '""') +
    '"'
  )
}
/** The found events as a table, in the words of the page. */
export function eventTable(list: LogEvent[], r: Roster) {
  return [
    [
      '秒',
      '类型',
      '来源',
      '目标',
      '技能',
      '技能 ID',
      '效果',
      '有效值',
      '过量或过杀',
      '暴击',
      '周期',
      '格挡',
      '抵抗',
      '打盾',
    ].map(t),
    ...list.map((e) => [
      e.t,
      t(kinds[e.kind]),
      r.origin(e),
      r.name(e.dst),
      abilityName(e.spell, e.spellId),
      e.spellId,
      e.extra && abilityName(e.extra, e.extraId),
      e.amount,
      e.excess,
      e.crit ? t('是') : '',
      e.periodic ? t('是') : '',
      e.blocked,
      e.resisted,
      e.shield,
    ]),
  ]
}
