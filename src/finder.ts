import { abilityMatch, abilityName, abilityQuery } from './abilityNames.ts'
import { englishTerm, t } from './locale.ts'
import { eventTextMatcher } from './playerNames.ts'
import { kinds } from './analysis.ts'
import { manaEvents, manaName } from './mana.ts'
import { effects, manaKind, manaKinds, manaSearchNames, regenDuration, savings, setClassNames, steady } from './manaCatalog.ts'
import { manaOrigin } from './manaEvidence.ts'
import { gearSet } from './lootDetails.ts'
import { traditional } from './traditional.ts'
import { item } from './loadout.ts'
import { isManaItem, supplyInfo, supplyKinds } from './supplyCatalog.ts'
import type { Actor, Fight, LogEvent } from './model.ts'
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
/** How many conditions of a query stand under 「更多条件」. A start and an end are one time range,
 *  and a kind that has a button of its own is in sight anyway. */
export const moreConditions = (q: Query, buttons: Record<string, string>) =>
  [q.who, q.src, q.dst, q.spell, q.mode, q.amount, q.from || q.to !== undefined].filter(Boolean).length +
  +!!(q.kind && !buttons[q.kind])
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

/** The original event stays intact for exact IDs, timestamps, replay and cross-links. */
export function eventName(e: LogEvent, r: Roster) {
  return e.kind === 'mana' && e.spellId
    ? manaName({ id: e.spellId, name: e.spell }, r.actors.get(e.dst))
    : abilityName(e.spell, e.spellId)
}
export function manaAliases(id: number, actor?: Actor) {
  const effect = effects.get(id)
  const supply = supplyInfo(id)
  const { inventory, set, ids } = manaOrigin(id, actor)
  const piece = inventory && item(inventory)
  const names = [
    ...manaKinds[manaKind(id)], ...(effect?.title ?? []), ...(manaSearchNames.get(id) ?? []),
    ...(supply ? [...supply.slice(1), traditional(supply[1]), ...supplyKinds[supply[0]]] : []),
    ...(supply?.[0] === 'mana' ? ['法力药水', '法力藥水', '藍藥'] : []),
    ...(piece ? [piece.zh, piece.en] : []),
  ]
  if (set) {
    const count = String(set.pieces)
    const numeral = '〇一二三四五六七八九'[set.pieces]
    names.push(set.en + ' ' + count + 'pc', count + '-piece')
    const owner = setClassNames.get(set.id)
    for (const label of new Set([set.zh, traditional(set.zh), gearSet(set.id)?.name[2], owner, owner && traditional(owner)])) {
      if (!label) continue
      names.push(label + count + '件套', label + ' ' + count + ' 件')
      if (numeral) names.push(label + numeral + '件套')
    }
  }
  return { ids, text: names.join(' ').toLowerCase() }
}

/** A separate action deliberately clears source, time and amount filters to include gifts and full overflow. */
export const receivedMana = (dst?: string): Query => dst ? { kind: 'mana', dst } : { kind: 'mana' }

// Let the same inventory/enchant ID find the use, the buff and the receipt.
export function relatedManaEvent(e: LogEvent) {
  const id = e.spellId
  if (!id) return false
  if (e.kind === 'mana') return true
  if (e.kind === 'cast') return isManaItem(id)
  return (e.kind === 'buff' || (e.kind === 'remove' && e.aura === 'buff')) &&
    (regenDuration.has(id) || steady.has(id) || savings.has(id))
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
  const aliases = new Map<string, ReturnType<typeof manaAliases>>()
  function related(e: LogEvent) {
    const key = e.dst + '|' + e.spellId
    if (!aliases.has(key)) aliases.set(key, manaAliases(e.spellId!, r.actors.get(e.dst)))
    return aliases.get(key)!
  }
  const matchSpell = (e: LogEvent, word: string) => {
    if (abilityMatch(e, word)) return true
    if (!relatedManaEvent(e)) return false
    const { ids, text } = related(e)
    // # is an exact log ID. Plain numbers also look up talent, item and set IDs.
    if (/^#?\d+(?:[\s,]+#?\d+)*$/.test(word))
      return word.split(/[\s,]+/).some((id) => !id.startsWith('#') && ids.has(+id))
    return text.includes(word)
  }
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
    if (match && !matchSpell(e, match)) return false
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
        relatedManaEvent(e) ? related(e).text : '',
        e.crit ? '暴击 crit' : '',
        e.periodic ? '周期 periodic' : '',
        e.taken ? '承伤 taken' : '',
        r.isBoss(e.src) ? '首领 boss' : '',
      ]
        .join(' ')
        .toLowerCase()
      if (
        !tokens.every((word) => /^#\d+$/.test(word) ? abilityMatch(e, word)
          : matches(text, word) || (/^\d+$/.test(word) && relatedManaEvent(e) && related(e).ids.has(+word)))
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
      list.length && list.every((e) => e.kind === 'mana') ? '溢出' : '过量或过杀',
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
      eventName(e, r),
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
