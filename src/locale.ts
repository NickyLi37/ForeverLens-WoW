import variants from './spellVariants.json' with { type: 'json' }
import type { Fight } from './model.ts'
import ui from './en.json' with { type: 'json' }
import abilities from './abilities.json' with { type: 'json' }
import { spellTranslation } from './spellLabels.ts'
import { traditional, translateOutsideNames } from './traditional.ts'
import { characterName } from './playerNames.ts'
const dictionary = new Map(Object.entries(ui))
const glossary = new Map(Object.entries(abilities))
export function addEncounterNames(
  entries: { name: string; nameEn: string; zone: string; zoneEn: string; aliases?: string[] }[],
) {
  for (const x of entries) {
    if (x.nameEn) {
      glossary.set(x.name, x.nameEn)
      glossary.set(x.name.split('，')[0], x.nameEn.split(',')[0])
    }
    const enAlias = x.aliases?.filter((name) => /^[a-z]/i.test(name)) || []
    const zhAlias = x.aliases?.filter((name) => /[㐀-鿿]/.test(name)) || []
    if (enAlias.length === 1 && zhAlias.length === 1) glossary.set(zhAlias[0], enAlias[0])
    if (x.zoneEn) glossary.set(x.zone, x.zoneEn)
  }
}
function stored(key: string) {
  try {
    return localStorage.getItem('foreverlens.' + key)
  } catch {
    return null
  }
}
export type Locale = 'en' | 'zh-CN' | 'zh-TW'
export type LanguageChoice = Locale | 'auto'
export const languageChoice = (s: unknown): LanguageChoice =>
  s === 'en' || s === 'zh-CN' || s === 'zh-TW' ? s : 'auto'
// Script subtags win over territory. WoW's four-letter locale codes and
// conventional BCP 47 language tags both occur in exported settings.
export function resolveLocale(choice: LanguageChoice, preferred: readonly string[]): Locale {
  if (choice !== 'auto') return choice
  for (const raw of preferred) {
    const tag = raw.trim().replaceAll('_', '-').toLowerCase()
    if (/^en(?:-|us$|gb$|$)/.test(tag)) return 'en'
    if (!/^zh(?:-|cn$|tw$|hk$|mo$|sg$|$)/.test(tag)) continue
    if (tag.includes('-hant')) return 'zh-TW'
    if (tag.includes('-hans')) return 'zh-CN'
    return /^zh-?(?:tw|mo|hk)(-|$)/.test(tag) ? 'zh-TW' : 'zh-CN'
  }
  return 'en'
}
const systemLanguages = () =>
  typeof document === 'undefined' || typeof navigator === 'undefined'
    ? ['zh-CN']
    : window.lens?.systemLanguages?.length
      ? window.lens.systemLanguages
      : navigator.languages?.length ? navigator.languages : [navigator.language || 'en']
let choice = languageChoice(stored('language'))
let locale = resolveLocale(choice, systemLanguages())
let en = locale === 'en'
let light = stored('theme') === 'light'
export const selectedLanguage = () => choice
export const currentLocale = () => locale
export const language = () => en
export const theme = () => light
function apply() {
  if (typeof document === 'undefined') return
  document.documentElement.lang = locale
  const initial = document.getElementById('app')
  if (initial?.childElementCount === 0 && initial.textContent?.includes('正在读取'))
    initial.textContent = en ? 'Opening local combat data…' : locale === 'zh-TW' ? '正在讀取本機戰鬥資料…' : '正在读取本地战斗数据…'
  document.documentElement.dataset.theme = light ? 'light' : 'dark'
  document.title = en ? 'ForeverLens · WoW Forever' : locale === 'zh-TW' ? '無限戰紀 · ForeverLens' : '无限战纪 · ForeverLens'
}
apply()
export function preferences(value: LanguageChoice | boolean, day: boolean) {
  choice = typeof value === 'boolean' ? (value ? 'en' : 'zh-CN') : value
  locale = resolveLocale(choice, systemLanguages())
  en = locale === 'en'
  light = day
  apply()
  try {
    localStorage.setItem('foreverlens.language', choice)
    localStorage.setItem('foreverlens.theme', light ? 'light' : 'dark')
  } catch {
    /* Restricted browsers still apply the current session preferences. */
  }
}
const keyOf = (s: string) => s.trim().replace(/\s+/g, ' ')
// Spell names like 恢复 have several English equivalents. Trust a localized
// name only if its ID and the CN text agree and all uses here are unambiguous.
const byID: Record<number, string[]> = variants
let resolved = new Map<string, string>()
let playerNames = new Set<string>()
export function setFightLocale(f?: Fight) {
  resolved = new Map()
  playerNames = new Set()
  if (!f) return
  for (const a of f.actors)
    if (a.kind === 'player' || a.id.startsWith('Player-')) {
      playerNames.add(a.name)
      playerNames.add(characterName(a.name))
      playerNames.add(a.name.split('-')[0])
    }
  const add = (id: number | undefined, name: string | undefined) => {
    if (!id || !name) return
    const pair = byID[id]
    if (!pair || pair[0] !== name) return
    resolved.set(name, resolved.has(name) && resolved.get(name) !== pair[1] ? '' : pair[1])
  }
  for (const e of f.events) {
    add(e.spellId, e.spell)
    add(e.extraId, e.extra)
  }
  for (const e of f.mana ?? []) add(e.spellId, e.spell)
}
const commonNames = new Map([
  ['近战攻击', 'Melee'],
  ['近战', 'Melee'],
  ['近戰攻擊', 'Melee'],
  ['剔骨', 'Eviscerate'],
  ['演示·腐蚀', 'Demo · Corrosion'],
  ['演示·裂地', 'Demo · Shatter'],
  ['演示·回响', 'Demo · Echo'],
])
export function spellAlias(s: string, id?: number) {
  const entry = id ? byID[id] : null
  if (entry && entry[0] === s) return entry[1]
  return resolved.get(s) ?? (spellTranslation(s, id, 2) || glossary.get(s) || commonNames.get(s) || '')
}
export const englishTerm = (s: string) => dictionary.get(s) || spellAlias(s) || s
// Only exact known log terms are translated. Source names and GUIDs remain intact. A unit that
// stands apart from its number needs it for the singular.
export function t(s: string, before?: unknown): string {
  if (locale === 'zh-CN' || !/[\u3400-\u9fff]/.test(s)) return s
  const key = keyOf(s)
  if (playerNames.has(s)) return s
  if (locale === 'zh-TW') return traditional(s, playerNames)
  const value =
    (String(before) === '1' && singular[key]) || dictionary.get(key) || spellAlias(key)
  if (value) return (s[0].trim() ? '' : ' ') + value + (s.at(-1)?.trim() ? '' : ' ')
  // A mixed tooltip may contain a full name whose second half is itself a spell.
  return s.includes('-') ? translateOutsideNames(s, playerNames, translateParts) : translateParts(s)
}
// English needs the singular after a lone 1.
const singular: Record<string, string> = {
  人: 'player',
  项: 'item',
  个来源: 'source',
  场: 'fight',
  条: 'entry',
}
const translateWords = (s: string, before: string) =>
  s.replace(/[\u3400-\u9fff]+/g, (part, at: number) => {
    if (playerNames.has(part)) return part
    if (singular[part] && /(?:^|[^\d.,])1 $/.test(before + s.slice(0, at))) return singular[part]
    return dictionary.get(part) || spellAlias(part) || part
  })
// A composed message holds whole sentences and halves of them. Try those before single words.
const translateParts = (s: string) =>
  s.replace(/[，、]?[\u3400-\u9fff][\u3400-\u9fff，、：；]*。?/g, (part, at: number) => {
    const text = (!singular[part] && dictionary.get(part)) || translateWords(part, s.slice(0, at))
    return text.endsWith('.') && /^\S/.test(s.slice(at + part.length)) ? text + ' ' : text
  })
export const localName = (s: string) => (en ? glossary.get(s) || s : t(s))
/** The desktop program words its errors in both languages, as "中文 / English". */
export function hostError(e: unknown) {
  const [cn, us] = (e as Error).message.split(' / ')
  return (en && us) || cn
}
