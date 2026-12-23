// The optional probe writes a single flat SavedVariable. This is a data
// format, not a Lua reader. Never evaluate the file or accept other globals.
import { lootData, lootRow, type LootRow } from './lootData.ts'

export const probeFile = 'ForeverLensProbe.lua'
export const probeLimit = 32 * 1024
export const manaWraith = { encounter: 3312, map: 2959, npc: 246931 } as const
export const controls = [1156, 5191, 5192, 5193, 5194, 6473, 11815, 11946]
// A control of earlier exports. The item has left the loot list since.
const retired = '13164'
// The client's names of the inventory types, from 0.
const equip = ['NON_EQUIP_IGNORE', 'HEAD', 'NECK', 'SHOULDER', 'BODY', 'CHEST', 'WAIST', 'LEGS', 'FEET', 'WRIST',
  'HAND', 'FINGER', 'TRINKET', 'WEAPON', 'SHIELD', 'RANGED', 'CLOAK', '2HWEAPON', 'BAG', 'TABARD', 'ROBE',
  'WEAPONMAINHAND', 'WEAPONOFFHAND', 'HOLDABLE', 'AMMO', 'THROWN', 'RANGEDRIGHT', 'QUIVER', 'RELIC']

export type ClientLanguage = 'zh-CN' | 'zh-TW'
export function validCandidate(row: LootRow, name: string) {
  // The former Totem of Rebirth was replaced on the same item ID.
  return !(row[0] === 22345 && /重生[图圖][腾騰]/.test(name))
    && name.trim() === name && /\p{Script=Han}/u.test(name)
    && !/[\p{Cc}\p{Cf}\uFFFD|<>\\\[\]]|https?:|^#|^UNUSED/iu.test(name)
}

export function verifyNames(candidates: Map<number, string>, locale: ClientLanguage | 'en') {
  let agreeing = 0, contrary = 0
  const additions = new Map<number, string>()
  for (const [id, name] of candidates) {
    const row = lootRow(id)!
    const expected = locale === 'en' ? row[2] : locale === 'zh-TW' ? row[3] : row[1]
    if (expected) {
      if (row[1] === row[3] && locale !== 'en') continue
      if (expected === name) agreeing++
      else contrary++
    } else if (validCandidate(row, name)) additions.set(id, name)
  }
  if (agreeing < 5 || agreeing < 4 * contrary) throw Error('locale')
  return { additions, agreeing, contrary }
}

export type Observation = 'event' | 'history' | 'journal' | 'unit'
export function readProbe(data: ArrayBuffer) {
  if (data.byteLength > probeLimit) throw Error('size')
  const text = new TextDecoder('utf-8', { fatal: true }).decode(data)
  const payload = /^[ \r\n\t]*ForeverLensProbeDB[ \t]*=[ \t]*"([^"\\\r\n]+)"[ \r\n\t]*$/.exec(text)?.[1]
  if (!payload) throw Error('file')
  const [header, ...records] = payload.split(';')
  if (header !== 'FLP1:' + lootData.build) throw Error('build')
  const names = { 'zh-CN': new Map<number, string>(), 'zh-TW': new Map<number, string>() }
  const drops = new Map<number, Set<Observation>>()
  const creatures = new Set<number>()
  const fight = { seen: false, killed: false, creatures }
  if (records.length > 256) throw Error('length')
  for (const record of records) {
    const [kind, id, quality, level, slot, icon, itemClass, sub, name, ...rest] = record.split(':')
    if (kind === 'zhCN' || kind === 'zhTW') {
      if (id === retired) continue
      const tw = kind === 'zhTW'
      const row = lootRow(Number(id))
      const bucket = names[tw ? 'zh-TW' : 'zh-CN']
      if (!row || String(row[0]) !== id || bucket.has(row[0]) || rest.length
        || (row[tw ? 3 : 1] && !controls.includes(row[0]))
        || quality !== String(row[4]) || level !== String(row[5])
        || slot !== 'INVTYPE_' + equip[row[6]]
        || icon !== String(row[7]) || itemClass !== String(row[9]) || sub !== String(row[10])
        || !name || name.length > 100 || !validCandidate(row, name)) throw Error('item')
      bucket.set(row[0], name)
      continue
    }
    const suffix = manaWraith.map + ':' + manaWraith.encounter
    if (record === 'fight:' + suffix || record === 'kill:' + suffix) {
      fight.seen = true
      if (kind === 'kill') fight.killed = true
      continue
    }
    if (record === 'member:' + suffix + ':' + level && /^[1-9]\d{0,6}$/.test(level)) {
      creatures.add(Number(level))
      continue
    }
    // These records identify the *evidence*. A corpse alone is never a boss kill.
    const match = /^(event|history|journal|unit):(\d+):(\d+):([1-9]\d{0,6})$/.exec(record)
    if (!match || match[2] !== String(manaWraith.map)
      || match[3] !== String(match[1] === 'unit' ? manaWraith.npc : manaWraith.encounter))
      throw Error('source')
    const item = Number(match[4])
    const sources = drops.get(item) ?? new Set<Observation>()
    sources.add(match[1] as Observation)
    drops.set(item, sources)
  }
  if (creatures.size && !fight.seen) throw Error('source')
  return { names, drops, fight }
}

export async function loadProbe(file: File) {
  if (file.name.toLowerCase() !== probeFile.toLowerCase() || file.size > probeLimit)
    throw Error('file')
  return readProbe(await file.arrayBuffer())
}
