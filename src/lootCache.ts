// User-picked files stay in memory. Never walk game paths or evaluate Lua.
import { lootData, lootRow, type LootRow } from './lootData.ts'
import { loadProbe, probeFile, verifyNames } from './lootProbe.ts'
import type { Locale } from './locale.ts'

export const maxCacheBytes = 64 * 1024 * 1024
const targetBuild = Number(lootData.build.split('.').at(-1))
const XFTH = 0x48544658
const sparse = 0x919be54e
const search = 0x198e28b5
const names = new Map<Locale, Map<number, string>>()
let revision = 0
export const nameRevision = () => revision
export function localizedLootName(row: LootRow, locale: Locale) {
  return (locale === 'en' ? row[2] : locale === 'zh-TW' ? row[3] : row[1])
    ?? names.get(locale)?.get(row[0])
}

export function readItemCache(data: ArrayBuffer, locale: Locale) {
  const bytes = new Uint8Array(data)
  const view = new DataView(data)
  const int = (offset: number) => view.getUint32(offset, true)
  if (bytes.length > maxCacheBytes || bytes.length < 76 || int(0) !== XFTH
    || int(4) !== 9 || int(8) !== targetBuild) throw Error('build')
  const candidates = new Map<number, string>()
  const conflicts = new Set<number>()
  const decoder = new TextDecoder('utf-8', { fatal: true })
  for (let at = 44; at < bytes.length;) {
    if (at + 32 > bytes.length || int(at) !== XFTH) throw Error('record')
    const table = int(at + 16)
    const id = int(at + 20)
    const start = at + 32
    const end = start + int(at + 24)
    const status = bytes[at + 28]
    if (end > bytes.length) throw Error('length')
    at = end
    if (status !== 1 || (table !== sparse && table !== search)) continue
    const row = lootRow(id)
    if (!row || end - start > 16384) continue
    // WoW Forever 1.60.1.71542 ItemSparse has four leading strings, then
    // Display_lang and 302 fixed bytes. ItemSearchName starts with the name.
    const tail = end - (table === sparse ? 302 : 54)
    if (tail <= start || bytes[tail - 1] !== 0) continue
    const quality = bytes[table === sparse ? end - 2 : tail]
    const level = view.getUint16(table === sparse ? end - 22 : tail + 24, true)
    if (row[4] !== quality || row[5] !== level) continue
    if (table === sparse && bytes[end - 3] !== row[6]) continue
    let begin = start
    if (table === sparse) {
      for (let n = 0; n < 4; n++) {
        while (begin < tail && bytes[begin] !== 0) begin++
        begin++
      }
    }
    if (begin >= tail - 1 || tail - begin > 256) continue
    const name = decoder.decode(bytes.subarray(begin, tail - 1))
    if (name !== name.trim() || /[\x00-\x1f\x7f|<>\\\u202a-\u202e\u2066-\u2069]|https?:|^\[|^UNUSED/i.test(name))
      continue
    if (candidates.has(id) && candidates.get(id) !== name) conflicts.add(id)
    candidates.set(id, name)
  }
  for (const id of conflicts) candidates.delete(id)
  return verifyNames(candidates, locale)
}

export async function loadClientNames(file: File, locale: Locale) {
  const filename = file.name.toLowerCase()
  if (file.size > maxCacheBytes) throw Error('file')
  let additions: Map<number, string>
  if (filename === probeFile.toLowerCase() && locale !== 'en') {
    const probe = await loadProbe(file)
    additions = verifyNames(probe.names[locale], locale).additions
  } else if (filename === 'dbcache.bin') {
    additions = readItemCache(await file.arrayBuffer(), locale).additions
  } else throw Error('file')
  const current = names.get(locale) ?? new Map<number, string>()
  for (const [id, value] of additions) {
    if (current.has(id) && current.get(id) !== value) throw Error('conflict')
  }
  let count = 0
  for (const [id, value] of additions) {
    if (current.has(id)) continue
    current.set(id, value)
    count++
  }
  if (count) {
    names.set(locale, current)
    revision++
  }
  return count
}
