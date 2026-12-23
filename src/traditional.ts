// Render-only labels. Never change source strings, filter keys, filenames or actors.
import { taiwan } from './clientNames.ts'
import { catalog, zoneArtKey } from './catalog.ts'
import table from './locales/zhTW.json' with { type: 'json' }

const characters = new Map([...table.simplified].map((c, i) => [c, table.traditional[i]]))
const terms = new Map(Object.entries(table.terms))
const exact = new Map<string, string>()
for (const b of catalog) {
  exact.set(b.name, taiwan.bosses[b.encounter])
  exact.set(b.zone, taiwan.zones[zoneArtKey(b.zone)!])
}
// A sentence can hold these names already in their Taiwanese form.
for (const name of [...Object.values(taiwan.bosses), ...Object.values(taiwan.zones)])
  if (name) terms.set(name, name)
const parts = new RegExp([...terms.keys()].sort((a, b) => b.length - a.length).join('|') + '|[㐀-鿿]', 'gu')
// After a number or a counting word 只 counts animals and becomes 隻. Elsewhere it means "only".
const counted = /([每逐一二两三四五六七八九十几哪那这]|\d ?)只(只?)(?![有能要是会])/g
function convert(s: string) {
  return (
    exact.get(s) ||
    s
      .replace(counted, (_, before, again) => before + '隻' + (again && '隻'))
      .replace(parts, (key) => terms.get(key) ?? characters.get(key) ?? key)
  )
}
export function traditional(s: string, protectedNames?: ReadonlySet<string>): string {
  if (!/[㐀-鿿]/.test(s)) return s
  return translateOutsideNames(s, protectedNames, convert)
}
export function translateOutsideNames(
  s: string,
  protectedNames: ReadonlySet<string> | undefined,
  convert: (fragment: string) => string,
): string {
  if (!protectedNames?.size) return convert(s)
  if (protectedNames.has(s)) return s
  // Dynamic sentences may mix translated prose and a two-part character name.
  const hits = [...protectedNames].filter((n) => n && s.includes(n)).sort((a, b) => b.length - a.length)
  if (!hits.length) return convert(s)
  let text = '', cursor = 0
  for (let i = 0; i < s.length;) {
    const name = hits.find((n) => s.startsWith(n, i))
    if (name) {
      text += convert(s.slice(cursor, i)) + name
      cursor = i += name.length
    } else i++
  }
  return text + convert(s.slice(cursor))
}
