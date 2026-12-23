import { lootData, lootRow } from '../src/lootData.ts'

const slots = { 0: 'NON_EQUIP_IGNORE', 1: 'HEAD', 2: 'NECK', 3: 'SHOULDER', 5: 'CHEST', 6: 'WAIST', 7: 'LEGS',
  8: 'FEET', 9: 'WRIST', 10: 'HAND', 11: 'FINGER', 12: 'TRINKET', 13: 'WEAPON', 14: 'SHIELD', 15: 'RANGED',
  16: 'CLOAK', 17: '2HWEAPON', 18: 'BAG', 20: 'ROBE', 21: 'WEAPONMAINHAND', 22: 'WEAPONOFFHAND', 23: 'HOLDABLE',
  25: 'THROWN', 26: 'RANGEDRIGHT', 28: 'RELIC' }
export function probeRecord(id, locale, name) {
  const [, , , , quality, level, slot, icon, , kind, sub] = lootRow(id)
  return [locale, id, quality, level, 'INVTYPE_' + slots[slot], icon, kind, sub, name].join(':')
}
export function probeFixture(extra = [], locale = 'zhTW') {
  const records = [1156, 5191, 5192, 5193, 5194, 6473]
    .map((id) => probeRecord(id, locale, lootRow(id)[locale === 'zhTW' ? 3 : 1]))
  return 'ForeverLensProbeDB = "FLP1:' + lootData.build + ';' + [...records, ...extra].join(';') + '"'
}

// Minimal synthetic XFTH records exercise both layouts without shipping game caches.
export function fixture(code, extra, build = 71619) {
  const header = Buffer.alloc(44)
  header.write('XFTH')
  header.writeUInt32LE(9, 4)
  header.writeUInt32LE(build, 8)
  const chunks = [header]
  for (const [id, name, layout] of [
    ...lootData.items.filter((r) => r[1] && r[3] && r[1] !== r[3])
      .slice(0, 8).map((r, i) => [r[0], r[code], i % 2]),
    ...extra,
  ]) {
    const row = lootRow(id)
    const rec = Buffer.alloc(32)
    rec.write('XFTH')
    rec.writeUInt32LE(layout ? 0x919be54e : 0x198e28b5, 16)
    rec.writeUInt32LE(id, 20)
    const tail = Buffer.alloc(layout ? 302 : 54)
    tail.writeUInt16LE(row[5], layout ? 280 : 24)
    if (layout) tail[299] = row[6]
    tail[layout ? 300 : 0] = row[4]
    const content = Buffer.concat([Buffer.alloc(layout ? 4 : 0), Buffer.from(name + '\0'), tail])
    rec.writeUInt32LE(content.length, 24)
    rec[28] = 1
    chunks.push(rec, content)
  }
  return new Uint8Array(Buffer.concat(chunks)).buffer
}
