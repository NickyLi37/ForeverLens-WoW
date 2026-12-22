import { abilityMatch, abilityQuery } from './abilityNames.ts'
import { englishTerm } from './locale.ts'
import { eventTextMatcher } from './playerNames.ts'
import { kinds } from './analysis.ts'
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
export function findEvents(f: Fight, r: Roster, q: Query) {
  const tokens = q.free?.trim().toLowerCase().split(/\s+/).filter(Boolean) || []
  const matches = eventTextMatcher(r, tokens)
  const match = q.spell?.trim().toLowerCase()
  const deaths = r.deaths
  const selected = f.events.filter((e) => {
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
            : ![e.damage, e.heal, e.taken, r.actors.get(e.src)?.owner || e.src].includes(q.credit))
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
      (q.mode === 'direct' && (e.periodic || !['damage', 'heal'].includes(e.kind)))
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
  return f.events.filter(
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
