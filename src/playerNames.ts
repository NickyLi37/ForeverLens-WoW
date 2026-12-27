import type { Actor } from './model.ts'
import type { Roster } from './analysis.ts'

// Forever writes Given-Family-Realm-Region. Older archives and hand-made
// examples may already have a two-part name, or just one. Keep the spelling
// and separator from the log. Never use a display name as an actor key.
export function characterName(raw: string) {
  const [given, family] = raw.split('-', 2)
  return given && family ? given + '-' + family : given || raw
}

/** Players and pets: whoever has a name of his own, which hiding names takes away. */
const hasOwnName = (a: Actor) =>
  a.kind === 'player' || a.kind === 'pet' || !!a.owner || a.id.startsWith('Player-')

// Include the spelling players type in chat as well as the log spelling.
// Derive search terms from the visible label so a hidden roster stays hidden.
export function memberMatches(label: string, query: string) {
  const needle = query.trim().toLowerCase()
  const value = label.toLowerCase()
  if (value.includes(needle)) return true
  if (!value.includes('-')) return false
  const compact = needle.replace(/[-·・\s]/g, '')
  return !!compact && value.replace('-', '').includes(compact)
}

/** Whether a search finds a player or a pet by what the page calls him now. */
export function namesSomebody(r: Roster, text: string) {
  const words = text.toLowerCase().split(/\s+/).filter(Boolean)
  return [...r.actors.values()].filter(hasOwnName).some((a) => {
    const label = r.name(a.id).toLowerCase().replace(/ #\d+$/, '')
    // A spell number contains the numbers of hidden members by chance.
    const parts = r.hidden ? [] : label.split('-').filter(Boolean)
    return words.some((w) => memberMatches(label, w) || parts.some((part) => w.includes(part)))
  })
}

// Resolve alternate spellings once per search, not once per combat event.
// Keep the original terms as well: the same text might be part of a spell.
export function eventTextMatcher(r: Roster, words: readonly string[]) {
  const aliases = new Map<string, string[]>()
  if (words.length) {
    for (const player of r.team) {
      const label = r.name(player.id).toLowerCase().replace(/ #\d+$/, '')
      for (const word of words) {
        if (label.includes(word) || !memberMatches(label, word)) continue
        const matches = aliases.get(word)
        if (matches) matches.push(label)
        else aliases.set(word, [label])
      }
    }
  }
  return (text: string, word: string) =>
    text.includes(word) || !!aliases.get(word)?.some((label) => text.includes(label))
}

// Resolve and redact in one pass. A shared surname must not capture a
// mention of another player's full name or rewrite an anonymous label.
export function maskMentions(
  question: string,
  actors: Actor[],
  display: (id: string) => string,
  anonymous: (id: string) => string,
  en: boolean,
) {
  const mentioned = new Set<string>()
  const aliases = new Map<string, string | null>()
  const text = question.toLowerCase()
  function add(name: string, id: string) {
    const key = name.trim().toLowerCase()
    if (!key || key === '—' || !text.includes(key)) return
    aliases.set(key, aliases.has(key) && aliases.get(key) !== id ? null : id)
  }
  for (const a of actors) {
    if (!hasOwnName(a)) continue
    add(a.name, a.id)
    add(display(a.id), a.id)
    const [given, family] = a.name.split('-', 2)
    add(given, a.id)
    if (given && family && (a.kind === 'player' || a.id.startsWith('Player-'))) {
      add(family, a.id)
      for (const separator of ['-', '·', '・', ' ', '']) add(given + separator + family, a.id)
    }
  }
  const tokens = [...aliases.keys()]
    .sort((a, b) => b.length - a.length)
    .map((name) => name.replace(/[.*+?^$()|{}[\]\\]/g, '\\$&'))
  const ids = '(?:Player|Pet|Creature|Vehicle|GameObject)-[A-Za-z0-9-]+'
  const safe = question.replace(new RegExp([ids, ...tokens].join('|'), 'gi'), (word, offset) => {
    const id = aliases.get(word.toLowerCase())
    if (id === undefined) return en ? '[ID hidden]' : '[已隐藏标识]'
    if (id === null) return en ? '[Shared name]' : '[同名成员]'
    // Mask one-character surnames too, but do not silently narrow the
    // evidence because one occurred inside an unrelated word.
    const separate =
      (!offset || /\s/.test(question[offset - 1])) &&
      (offset + 1 === question.length || /\s/.test(question[offset + 1]))
    if (word.length > 1 || separate) mentioned.add(id)
    return anonymous(id)
  })
  return { safe, mentioned }
}
