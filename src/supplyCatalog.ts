import { spellLabels } from './spellLabels.ts'
import source from './consumables.json' with { type: 'json' }
import type { LogEvent } from './model.ts'

// The key is a combat spell, not an inventory item. Several items share a spell.
export const supplyKinds = {
  flask: ['合剂', 'Flask'],
  elixir: ['药剂', 'Elixir'],
  food: ['属性食物', 'Food'],
  xp: ['进食经验', 'Food XP'],
  meal: ['其他食物', 'Other food'],
  scroll: ['卷轴', 'Scroll'],
  tonic: ['魂能与其他', 'Other boosts'],
  world: ['世界增益', 'World buff'],
  team: ['团队增益', 'Raid buff'],
  passive: ['其他效果', 'Other effect'],
  burst: ['爆发药水', 'Offensive potion'],
  mending: ['治疗爆发', 'Mender potion'],
  mana: ['蓝药', 'Mana potion'],
  health: ['血药', 'Healing potion'],
  both: ['回春药水', 'Rejuvenation'],
  rune: ['符文', 'Rune'],
  stone: ['治疗石', 'Healthstone'],
  gem: ['法力宝石', 'Mana gem'],
  defense: ['防护药水', 'Protection'],
  gear: ['装备主动', 'Equipment'],
  other: ['其他补给', 'Other item'],
}
export type SupplyKind = keyof typeof supplyKinds
type Entry = [SupplyKind, string, string]
const index = source as unknown as Record<number, Entry>
export function supplyInfo(id: number | undefined) {
  return id && Object.hasOwn(index, id) ? index[id] : undefined
}
// All eight v22 flask effects in this catalog use duration index 367.
// Bound carry-over even when the log omits the removal.
export const flaskSeconds = 2 * 60 * 60
export const isFlask = (id?: number) => supplyInfo(id)?.[0] === 'flask'
// The same criteria apply before and after the encounter marker. Flasks
// cannot stack or be applied to a teammate by another player.
export function isFlaskActivation(e: Omit<LogEvent, 't'>) {
  return (
    isFlask(e.spellId) &&
    e.kind === 'buff' &&
    e.aura === 'buff' &&
    (!e.src || e.src === e.dst) &&
    !e.stackDown &&
    (!e.extra || e.extra === '刷新')
  )
}
export const flaskSpells = Object.keys(index).map(Number).filter(isFlask)
export const prepSeconds = (id: number) => (isFlask(id) ? flaskSeconds : 30)

// The log, inventory and player shorthand may use different names. These
// are search terms only. Identification always uses the combat spell ID.
export const supplyAliases: Record<number, string[]> = {
  438: ['次级法力恢复', 'Lesser mana recovery'],
  17530: ['超强法力恢复', 'Superior mana recovery'],
  17627: ['萃取智慧'],
  17628: ['至高能量'],
  17629: ['多彩抗性'],
  1293741: ['自然轻功合剂', '自然轻攻合剂', '自然侵功合剂', '自然輕功合劑', '自然侵攻合劑'],
  1293743: ['自然迅捷合剂', '自然精准合剂 · 急速'],
}
export function canUseItem(id: number | undefined) {
  const label = supplyInfo(id)
  return Boolean(
    label && !['world', 'team', 'passive', 'xp', 'food', 'meal', 'scroll'].includes(label[0]),
  )
}
// Filed under other kinds, yet used for their mana: roots, drinks and one robe.
export const periodicManaItems = new Map([[21955, 10], [15822, 12], [24360, 12]])
const alsoMana = new Set([15701, 18385, 18832, 19199, 21955, 29236, 1295688])
/** What a player uses himself to get mana back. */
export const isManaItem = (id: number) =>
  ['mana', 'both', 'gem', 'rune'].includes(supplyInfo(id)?.[0] ?? '') || alsoMana.has(id)
for (const key of Object.keys(index)) {
  const id = Number(key)
  const label = spellLabels(id)[1]
  if (label) (supplyAliases[id] ??= []).push(label)
  // CAST_SUCCESS and ENERGIZE often both say only "Restore Mana".
  if (isManaItem(id)) (supplyAliases[id] ??= []).push(...index[id].slice(1))
}
export function supplyName(id: number, en: boolean) {
  return supplyInfo(id)?.[en ? 2 : 1] || '#' + id
}
