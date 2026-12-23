import type { LogEvent } from './model.ts'
import { spellLabels, spellTranslation } from './spellLabels.ts'
import { spellAlias, t, currentLocale } from './locale.ts'
import { traditional } from './traditional.ts'
import { supplyAliases } from './supplyCatalog.ts'
export function isMelee(id?: number, name = '') {
  return (
    id === 6603 ||
    ((id == null || id === 0) &&
      /^(?:近战攻击|近战|近戰攻擊|近戰|melee(?: attack)?|auto[ -]?attack|swing(?:_damage(?:_landed)?|_missed)?)$/i.test(
        name.trim(),
      ))
  )
}

// Every client logs damage from the environment under these English words.
const environment = new Map([
  ['Falling', '坠落'],
  ['Drowning', '溺水'],
  ['Fatigue', '疲劳'],
  ['Fire', '火焰'],
  ['Lava', '熔岩'],
  ['Slime', '软泥'],
])

export function abilityName(name: string, id?: number, locale = currentLocale()) {
  const spoken = !id && locale !== 'en' && environment.get(name)
  if (spoken) return locale === 'zh-TW' ? traditional(spoken) : spoken
  if (locale === 'zh-TW') return spellTranslation(name, id, 1) || traditional(name)
  if (locale === 'zh-CN') return spellTranslation(name, id, 0) || name
  return spellAlias(name, id) || t(name)
}
export function abilityQuery(e: LogEvent) {
  return [
    e.spell,
    e.extra,
    ...spellLabels(e.spellId),
    ...spellLabels(e.extraId),
    spellAlias(e.spell, e.spellId),
    spellAlias(e.extra || '', e.extraId),
    ...(supplyAliases[e.spellId || 0] || []),
    ...(supplyAliases[e.extraId || 0] || []),
    e.spellId,
    e.extraId,
    isMelee(e.spellId, e.spell) ? '6603 Melee auto attack swing 近战攻击' : '',
    ...(!e.spellId && environment.has(e.spell)
      ? [environment.get(e.spell), abilityName(e.spell)]
      : []),
  ]
    .join(' ')
    .toLowerCase()
}
/** `#123`, `123` or several IDs such as `#123 #456` match by number, anything else by name. */
export function abilityMatch(e: LogEvent, raw: string) {
  if (/^#?\d+(?:[\s,]+#?\d+)*$/.test(raw))
    return raw.split(/[\s,]+/).some((part) => {
      const id = Number(part.replace(/^#/, ''))
      return e.spellId === id || e.extraId === id || (id === 6603 && isMelee(e.spellId, e.spell))
    })
  return abilityQuery(e).includes(raw.toLowerCase())
}
