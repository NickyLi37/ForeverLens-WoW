import { isMelee } from './abilityNames.ts'
import { dayOne, pad } from './analysis.ts'
import { roleNames, type Role } from './guidebook.ts'
import { currentLocale, language, t } from './locale.ts'
import { memberNumbers } from './memberCodes.ts'
import type { Fight } from './model.ts'
import type { Book } from './storage.ts'

const stamp = '\\d{4}-\\d\\d-\\d\\dT\\d\\d:\\d\\d:\\d\\d\\.\\d{3}'
const guid = '[A-Z][A-Za-z]+-\\d+-[0-9A-Fa-f-]+'
const literal = (s: string) => s.replace(/[.*+?^$()|{}[\]\\]/g, '\\$&')

type Tally = { damage: number; heal: number; swings: number; faced: number }
/** Everyone who was in the group at least once, in order of appearance. */
function tallies(fights: Fight[]) {
  const members = new Map<string, Tally>()
  for (const f of fights) {
    const kinds = new Map(f.actors.map((a) => [a.id, a.kind]))
    const team = f.actors.filter((a) => a.kind === 'player')
    for (const { id } of team)
      if (!members.has(id)) members.set(id, { damage: 0, heal: 0, swings: 0, faced: 0 })
    let faced = 0
    for (const e of f.events) {
      const dealt = e.damage && members.get(e.damage)
      const healed = e.heal && members.get(e.heal)
      if (dealt) dealt.damage += e.amount || 0
      if (healed) healed.heal += e.amount || 0
      const kind = e.taken && isMelee(e.spellId, e.spell) && kinds.get(e.src)
      if (kind !== 'boss' && kind !== 'enemy') continue
      const target = members.get(e.taken!)
      if (target) target.swings++
      faced++
    }
    for (const { id } of team) members.get(id)!.faced += faced
  }
  return members
}
// Healers heal far more than they hit. Tanks take the enemy's melee swings: more
// than a tenth of them over the pulls they attended, other members hardly any.
const roleOf = ({ damage, heal, swings, faced }: Tally): Role =>
  heal > damage ? 'heal' : swings * 10 > faced ? 'tank' : 'dps'
/** What a member did in one fight. */
export function memberRole(f: Fight, id: string): Role | undefined {
  const tally = tallies([f]).get(id)
  return tally && roleOf(tally)
}

/**
 * Copies a report for the export without names, one fight at a time. One member keeps one code in
 * every pull, with the number that hidden names and the CSV files use, and pulls keep their distance in time, so replay, gear, rulings and comparisons still
 * line up. Every string passes through text(), including those of fields added to the model later.
 */
export function nameless(books: Book[]) {
  const fights = books.flatMap((b) => b.fights)
  const names = new Map<string, string>()
  const members = tallies(fights)
  const numbers = memberNumbers([...members.keys()])
  for (const [id, tally] of members)
    names.set(id, roleNames[currentLocale()][roleOf(tally)] + ' ' + pad(numbers.get(id)!))
  // Longest spelling first. A first name alone can also be part of a spell name.
  const spelled = new Map<string, string>()
  let others = 0,
    pets = 0
  for (const a of fights.flatMap((f) => f.actors)) {
    const player = a.id.startsWith('Player-')
    if (!player && !a.id.startsWith('Pet-')) continue
    if (!names.has(a.id))
      names.set(a.id, player ? t('其他玩家') + ' ' + ++others : t('召唤物') + ' ' + ++pets)
    const parts = a.name.split('-')
    for (let n = parts.length; player && n > 1; n--) {
      const spelling = parts.slice(0, n).join('-')
      if (!spelled.has(spelling)) spelled.set(spelling, names.get(a.id)!)
    }
  }
  const log = language() ? 'Log' : t('日志')
  const files = new Map(books.map((b, i) => [b.file, log + ' ' + (i + 1)]))
  const fightTimes = (list: Book[]) =>
    list
      .flatMap((b) => [
        ...b.fights.map((f) => f.started),
        ...(b.gaps || []).flatMap((g) => [g.from, g.to]),
      ])
      .sort()
  const allTimes = (list: Book[]) =>
    [
      ...fightTimes(list),
      ...list.flatMap((b) => [
        ...(b.recordings || []).flatMap((r) => [r.from, r.to]),
        ...(b.emptyResets || []).map((r) => r.started),
      ]),
    ].sort()
  // An opened report without names counts its days already. How much later a log added
  // to it was, nobody can tell, so that log begins on the day after.
  const opened = books.filter((b) => b.nameless)
  const last = allTimes(opened).at(-1)
  const first = last ? Date.parse(last.slice(0, 10)) + 86400000 : dayOne
  const fresh = books.filter((b) => !b.nameless)
  const anchor = fightTimes(fresh)[0] ?? allTimes(fresh)[0]
  const start = anchor ? Date.parse(anchor + 'Z') : NaN
  const shift = (s: string) => {
    const time = Date.parse(s + 'Z')
    if (!Number.isFinite(start) || !Number.isFinite(time) || time < first) return s
    return new Date(first + time - start).toISOString().slice(0, -1)
  }
  const ids = new Map<string, string>()
  function code(id: string) {
    if (!ids.has(id)) {
      // Keep the unit type and the NPC number, which mechanics are recognized by. The rest
      // names a realm, an instance and a spawn time. Demo positions fit no map, see mapOptions().
      const [kind, realm, , , , npc] = id.split('-')
      const fresh = ids.size + 1
      ids.set(
        id,
        kind === 'Player'
          ? [kind, realm === '9900' ? realm : 0, fresh].join('-')
          : [kind, 0, 0, 0, 0, (kind !== 'Pet' && npc) || 0, fresh].join('-'),
      )
    }
    return ids.get(id)!
  }
  // A fight's own id starts with its file name.
  const pattern = new RegExp(
    [
      '^(?:' + [...files.keys()].map(literal).join('|') + ')(?=\\||$)',
      guid,
      stamp,
      ...[...spelled.keys()].sort((a, b) => b.length - a.length).map(literal),
    ].join('|'),
    'g',
  )
  const known = new Map<string, string>()
  function text(s: string) {
    let clean = known.get(s)
    if (clean === undefined) {
      clean = s.replace(pattern, (part) =>
        files.get(part) ?? spelled.get(part) ?? (/^\d/.test(part) ? shift(part) : code(part)),
      )
      known.set(s, clean)
    }
    return clean
  }
  function copy<T>(value: T): T {
    if (typeof value === 'string') return text(value) as T
    if (!value || typeof value !== 'object') return value
    if (Array.isArray(value)) return value.map(copy) as T
    const out: Partial<T> = {}
    for (const key in value) out[key] = copy(value[key])
    return out as T
  }
  return {
    head: ({ source: _source, ...book }: Omit<Book, 'fights'>) => ({ ...copy(book), nameless: true as const }),
    fight(f: Fight) {
      const out = copy(f)
      delete out.recorder
      // By id, not by spelling: two characters can share a name, and pets are named freely.
      out.actors.forEach((a, i) => {
        a.name = names.get(f.actors[i].id) ?? a.name
      })
      return out
    },
  }
}
export function withoutNames(books: Book[]): Book[] {
  const { head, fight } = nameless(books)
  return books.map(({ fights, ...rest }) => ({ ...head(rest), fights: fights.map(fight) }))
}
