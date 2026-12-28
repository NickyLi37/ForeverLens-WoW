// Supplement to the log receipts. These facts never have an amount or enter a gain total.
import { abilityName } from './abilityNames.ts'
import { gearReport, item, itemName, talentBuild, type TalentNode } from './loadout.ts'
import { gearEffectText, gearSet, setBonusText } from './lootDetails.ts'
import { currentLocale, language, t } from './locale.ts'
import {
  auraMp5, castEffects, conditionalTalents, effects, gearModifiers, gearSavings, mageArmor, manaEnchants, manaItems, manaKind, manaKinds,
  meditation, passiveTalents, regenDuration, savings, savingGearProcs, savingProcs, savingTalents,
  setModifiers, setProcs, setSavings, sourceItems, steady, talentEffects, type ManaKind,
} from './manaCatalog.ts'
import type { ManaMember } from './mana.ts'
import type { Actor, Fight } from './model.ts'
import { isManaItem, periodicManaItems, supplyInfo, supplyName } from './supplyCatalog.ts'
import { teamSupplies } from './supplies.ts'

export type ManaSet = { id: number; zh: string; en: string; pieces: number }
type WornSet = ManaSet & { item: number; count: number }
export function manaSets(actor: Actor): WornSet[] {
  return (gearReport(actor)?.sets ?? []).flatMap(({ id, zh, en }) => {
    const ids = new Set(actor.gear?.filter((g) => g.id && item(g.id)?.set === id).map((g) => g.id))
    return ids.size < 2 ? [] : [{ id, zh, en, count: ids.size, item: [...ids][0], pieces: ids.size }]
  })
}
export function setLabel({ id, zh, en, pieces }: ManaSet, english = language()) {
  if (english) return en + ' ' + pieces + 'pc'
  const name = currentLocale() === 'zh-TW' && gearSet(id)?.name[2]
  return (name || t(zh || en || '#' + id)) + ' ' + pieces + ' 件'
}
export function procSets(id: number, actor: Actor) {
  const rules = setProcs.filter((p) => p.gain === id)
  return rules.length ? manaSets(actor).flatMap((set) => rules
    .filter((p) => p.set === set.id && p.pieces <= set.count)
    .map((p) => ({ ...set, pieces: p.pieces, trigger: p.trigger }))) : []
}
/** Same related spell, set and inventory IDs for search, source details and CSV. */
export function manaOrigin(id: number, actor?: Actor, talent?: TalentNode) {
  const matches = actor ? procSets(id, actor) : []
  const set = matches.length === 1 ? matches[0] : undefined
  const gear = sourceItems.get(id)
  const inventory = gear ?? manaItems.get(id)
  const ids = new Set(set?.trigger ? [set.trigger] : effects.get(id)?.links)
  if (set) ids.add(set.id)
  if (inventory) ids.add(inventory)
  if (talent) ids.add(talent.spell)
  ids.delete(id)
  return { gear, inventory, set, ids }
}
export const kindLabel = (kind: ManaKind) => language() ? manaKinds[kind][1] : t(manaKinds[kind][0])
export function effectName(id: number, name = '') {
  const en = language()
  if (isManaItem(id)) return t(supplyName(id, en))
  const term = effects.get(id)?.title
  if (term) return en ? term[1] : currentLocale() === 'zh-TW' && term[2] ? term[2] : t(term[0])
  const gear = sourceItems.get(id)
  if (gear) return itemName(gear, en)
  return supplyInfo(id) ? t(supplyName(id, en)) : abilityName(name, id) || '#' + id
}

type State = 'passive' | 'available' | 'opening' | 'cast' | 'saving' | 'aura' | 'conditional'
export type ManaEvidence = {
  /** Effect ID when known. A set modifier without an effect has only a set ID. */
  id?: number
  kind: ManaKind
  state: State
  set?: ManaSet
  gear?: number
  enchant?: number
  talent?: TalentNode
  name?: string
  times?: number[]
}
export function evidenceName(e: ManaEvidence) {
  if (e.set) return setLabel(e.set)
  if (e.enchant) return (language() ? 'Enchant · ' : t('附魔 · ')) + effectName(e.id!)
  if (e.gear) return itemName(e.gear, language())
  if (e.talent) {
    const tw = currentLocale() === 'zh-TW' && e.id && effects.get(e.id)?.title[2]
    const title = language() ? e.talent.en : tw || t(e.talent.zh || e.talent.en)
    return title + ' ' + e.talent.rank + '/' + e.talent.max
  }
  return effectName(e.id!, e.name)
}
export function evidenceStatus(e: ManaEvidence) {
  const en = language()
  switch (e.state) {
    case 'cast': return en ? 'Used · no matching gain or buff' : t('已使用 · 未见对应回蓝或增益')
    case 'available': return regenDuration.has(e.id!)
      ? en ? 'No matching buff recorded' : t('未见对应增益')
      : en ? 'No matching mana gain recorded' : t('未见对应回蓝事件')
    case 'opening': return en ? 'Present at pull' : t('开战已有')
    case 'saving': return en ? 'Cost reduction' : t('节省法力')
    case 'aura': return en ? 'Buff observed' : t('已见增益')
    case 'passive': return en ? 'Passive modifier' : t('被动效果')
    case 'conditional': return en ? 'Talent learned · conditional' : t('已点天赋 · 有生效条件')
  }
}
export function evidenceDetail(e: ManaEvidence) {
  const en = language()
  if (e.set) return setBonusText(e.set.id, e.set.pieces)
  if (e.talent) {
    const pct = meditation.get(e.talent.node)?.[e.talent.rank - 1]
    if (pct) return en ? pct + '% of Spirit regen continues while casting' : t('施法时保留 ' + pct + '% 精神回蓝')
  }
  if (e.id && mageArmor.has(e.id))
    return en ? '50% of Spirit regen continues while casting' : t('施法时保留 50% 精神回蓝')
  const mp5 = e.id && auraMp5.get(e.id)
  if (mp5) return en ? '+' + mp5 + ' mana per 5 s while active.' : t('生效期间每 5 秒回复 ' + mp5 + ' 点法力。')
  if (e.id === 1328032) return en ? 'Mana regeneration increased by 30%.' : t('生效期间法力回复速度提高 30%。')
  if (e.gear) return gearEffectText(e.gear)
  if (e.id === 1299796) return en ? 'A proc doubles Spirit for 10 s.' : t('触发后精神提高 100%，持续 10 秒。')
  return ''
}

export function castingRegen(actor: Actor) {
  let pct = 0
  for (const talent of actor.talents ?? [])
    pct = Math.max(pct, meditation.get(talent.node)?.[talent.rank - 1] ?? 0)
  if (actor.opening?.some((a) => mageArmor.has(a.spell))) pct += 50
  if (manaSets(actor).some((s) => s.id === 490 && s.count >= 3)) pct += 15
  if (actor.spec === 1489 && actor.gear?.some((g) => g.id === 249398)) pct += 8
  return Math.min(100, pct)
}
function loadout(row: ManaMember) {
  const { actor, mechanisms, sources, buffs } = row
  const present = (id: number) => sources.some((s) => s.id === id) || buffs.some((b) => b.id === id)
  for (const set of manaSets(actor)) {
    for (const { set: id, pieces, gain } of setProcs) {
      if (set.id === id && set.count >= pieces && !present(gain))
        mechanisms.push({ id: gain, state: 'available', kind: 'set', set: { ...set, pieces } })
    }
    for (const [rules, state] of [[setModifiers, 'passive'], [setSavings, 'saving']] as const)
      for (const [id, pieces] of rules) if (set.id === id && set.count >= pieces)
        mechanisms.push({ kind: 'set', state, set: { ...set, pieces } })
  }
  for (const tab of talentBuild(actor)?.tabs ?? []) for (const talent of tab.nodes) {
    if (!talent.rank) continue
    const id = talentEffects.get(talent.node)
    if (id) {
      const source = sources.find((s) => s.id === id) ?? buffs.find((b) => b.id === id)
      // A party member's Dark Inspiration does not prove the recipient procced their talent.
      if (id === 1326168 && source && 'spans' in source && source.spans.some((s) => s.begin.src !== actor.id))
        mechanisms.push({ id, talent, state: 'conditional', kind: 'talent' })
      else if (source) source.talent = talent
      else mechanisms.push({ id, talent, state: 'available', kind: 'talent' })
    } else if (conditionalTalents.has(talent.node))
      mechanisms.push({ id: talent.spell, talent, state: 'conditional', kind: 'talent' })
    else if (meditation.has(talent.node) || passiveTalents.has(talent.node))
      mechanisms.push({ id: talent.spell, talent, state: 'passive', kind: 'talent' })
    else if (savingTalents.has(talent.node))
      mechanisms.push({ id: savingProcs.get(talent.node) ?? talent.spell, talent, state: 'saving', kind: 'talent' })
  }
  const worn = new Set(actor.gear?.map((g) => g.id))
  if (actor.spec === 1489 && worn.has(249398)) mechanisms.push({ gear: 249398, state: 'passive', kind: 'gear' })
  for (const gear of worn) {
    if (gearModifiers.has(gear)) mechanisms.push({ gear, state: 'passive', kind: 'gear' })
    if (gearSavings.has(gear)) mechanisms.push({ id: savingGearProcs.get(gear), gear, state: 'saving', kind: 'gear' })
  }
  for (const enchant of new Set(actor.gear?.map((g) => g.enchant))) {
    const id = enchant && manaEnchants.get(enchant)
    if (id && !present(id)) mechanisms.push({ id, enchant, state: 'available', kind: 'gear' })
  }
  for (const [id, gear] of sourceItems) if (worn.has(gear) && !present(id))
    mechanisms.push({ id, gear, kind: 'gear', state: 'available' })
  for (const { spell: id } of actor.opening ?? []) {
    if (present(id) || (id === 408510 && present(408511))) continue
    const existing = mechanisms.find((e) => e.id === id)
    if (existing) {
      if (existing.state === 'available' && (steady.has(id) || regenDuration.has(id))) existing.state = 'opening'
      continue
    }
    if (steady.has(id) || regenDuration.has(id) || savings.has(id)) mechanisms.push({
      id, state: savings.has(id) ? 'saving' : 'opening', kind: manaKind(id),
    })
  }
}

/** A cast, a buff and a receipt can all describe the same use. Keep only supplemental evidence. */
export function manaEvidence(f: Fight, team: Map<string, ManaMember>) {
  for (const row of team.values()) loadout(row)
  const matched = new Set<string>()
  if (f.mana?.some((e) => e.periodic && periodicManaItems.has(e.spellId))) {
    for (const { actor, uses } of teamSupplies(f)) for (const u of uses) {
      if (!u.ticks || u.t < 0 || u.evidence === 'prep') continue
      const source = team.get(actor.id)?.sources.find((s) => s.id === u.id)
      if (source) {
        source.uses = (source.uses ?? 0) + 1
        matched.add([actor.id, u.id, u.t].join('|'))
      }
    }
  }
  for (const e of f.events) {
    const spell = e.spellId
    if (!spell || e.t < 0 || e.t > f.duration) continue
    let id = spell
    let state: State
    let row = team.get(e.dst)
    if (e.kind === 'cast') {
      const gain = castEffects.get(spell) ?? (isManaItem(spell) ? spell : undefined)
      if (!gain) continue
      id = gain
      if (spell !== 29166) row = team.get(e.src)
      if (!row || matched.has([row.actor.id, id, e.t].join('|')) ||
        row.sources.some((s) => s.id === id && s.events.some((v) =>
          v.t >= e.t - .75 && (v.periodic ? !periodicManaItems.has(id) && v.t <= e.t + 5 : v.t <= e.t + .75))) ||
        row.buffs.some((b) => b.id === id && b.spans.some((s) => s.first <= e.t + .75 && s.last >= e.t))) continue
      state = 'cast'
    } else if (e.kind === 'buff' && !e.stackDown && (!e.extra || e.extra === '刷新')) {
      if (!row || !(steady.has(id) || savings.has(id))) continue
      if (row.sources.some((s) => s.id === id || (id === 408510 && s.id === 408511))) continue
      state = savings.has(id) ? 'saving' : 'aura'
    } else continue
    const entry = row.mechanisms.find((m) => m.id === id && m.state !== 'passive')
    if (entry) {
      if (state === 'cast' && entry.state === 'aura') continue
      if (entry.state !== state) entry.times = []
      entry.state = state
      const times = entry.times ??= []
      if (times.at(-1) !== e.t) times.push(e.t)
    } else row.mechanisms.push({ id, kind: manaKind(id), state, name: e.spell, times: [e.t] })
  }
}
