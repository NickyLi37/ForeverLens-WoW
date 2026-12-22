import { isMelee } from './abilityNames.ts'
import type { Fight } from './model.ts'
import { dungeonName, encounterEntry, identifyBoss, zoneArtKey } from './catalog.ts'
import banners from '../art/banners/index.json' with { type: 'json' }
export type Theme = 'deep' | 'hyjal' | 'onyxia' | 'neutral'
declare const ART_ICONS: {
  pictures: Record<string, string>
  spells: Record<string, string>
  fallback: Record<string, 'item' | 'related'>
}
const archive = typeof ART_ICONS === 'undefined' ? undefined : ART_ICONS
export function classIcon(spec?: number) {
  return spec ? archive?.pictures['class/' + spec] || '' : ''
}
const exampleIcons: Record<string, string> = {
  '演示·腐蚀': 'spell_shadow_abominationexplosion',
  '演示·裂地': 'spell_nature_earthquake',
  '演示·回响': 'spell_shadow_psychicscream',
}
export function spellIcon(id?: number, name = '') {
  const key = Object.hasOwn(exampleIcons, name)
    ? exampleIcons[name]
    : isMelee(id, name)
      ? 'ability_meleedamage'
      : id
        ? archive?.spells[id]
        : name === 'Falling'
          ? 'spell_magic_featherfall'
          : name === 'Fire'
            ? 'spell_fire_fire'
            : ''
  return key && key !== 'temp' ? archive?.pictures['spell/' + key] || '' : ''
}
/** An item or talent icon by its client file name. Unknown IDs have no invented icon. */
export function gameIcon(name: string) {
  return name ? archive?.pictures['spell/' + name] || '' : ''
}
export function iconSource(id?: number, name = '') {
  if (isMelee(id, name)) return 'melee'
  if (Object.hasOwn(exampleIcons, name)) return 'related'
  if (!id && spellIcon(id, name)) return 'related'
  if (!id || !spellIcon(id, name)) return 'generic'
  return archive?.fallback[id] || 'spell'
}
export function encounterIcon(encounter: number) {
  const id = encounterEntry(encounter)?.encounter || encounter
  return archive?.pictures['boss/' + id] || ''
}
export function zoneIcon(zone: string) {
  const key = zoneArtKey(zone)
  return key ? archive?.pictures['zones/' + key] || '' : ''
}
export function raidCover(map: number) {
  return archive?.pictures['raid/' + map] || ''
}
export function zoneFocus(zone: string) {
  const key = zoneArtKey(zone)
  return key ? (banners[key as keyof typeof banners]?.focus ?? 50) : 50
}
export function wideScene(zone: string) {
  const key = zoneArtKey(zone)
  const src = key && archive?.pictures['wide/' + key]
  if (!src || !key) return
  const focal: Record<string, number> = {
    33: 53,
    34: 32,
    36: 54,
    43: 52,
    47: 56,
    48: 28,
    70: 40,
    90: 64,
    109: 37,
    129: 45,
    189: 28,
    209: 49,
    229: 27,
    '229-upper': 43,
    230: 32,
    249: 28,
    289: 32,
    329: 39,
    349: 17,
    389: 36,
    429: 39,
  }
  return { src, focus: focal[key] ?? 48, originalWidth: banners[key as keyof typeof banners].width }
}
export function zoneTheme(zone: string): Theme {
  switch (zoneArtKey(zone)) {
    case '3052':
      return 'deep'
    case '2981':
      return 'hyjal'
    case '249':
      return 'onyxia'
    default:
      return 'neutral'
  }
}
export function raidTheme(f: Fight): Theme {
  const map = f.mapId || 0
  if (
    f.encounter === 1084 ||
    map === 249 ||
    /奥妮[克柯][希西]亚|奧妮克希亞|onyxia/i.test(f.name + f.zone)
  )
    return 'onyxia'
  if (
    map === 2981 ||
    f.difficulty === 242 ||
    (f.encounter >= 3337 && f.encounter <= 3349) ||
    /海加[尔爾]峰|海加[尔爾]山|hyjal summit|根源尖塔|渊林/i.test(f.zone)
  )
    return 'hyjal'
  if (
    map === 3052 ||
    f.difficulty === 243 ||
    (f.encounter >= 3483 && f.encounter <= 3491) ||
    /深穴|barrow deeps/i.test(f.zone)
  )
    return 'deep'
  return zoneTheme(dungeonName(f))
}
export function bossIcon(f: Fight) {
  if (f.result === 'pack') return ''
  const id = raidTheme(f) === 'onyxia' ? 1084 : (identifyBoss(f)?.encounter ?? f.encounter)
  return encounterIcon(id)
}
export function raidName(f: Fight) {
  return { deep: '深穴', hyjal: '海加尔峰', onyxia: '奥妮克希亚的巢穴', neutral: dungeonName(f) }[
    raidTheme(f)
  ]
}
