import type { Fight } from './model.ts'

// One number for each character while the window is open. Hidden names, every table or text that
// leaves the app and the report without names all read it, so 「队员 07」 is the same person on
// every page and in every file.
const numbers = new Map<string, number>()

/** Numbers members in the order they first took part. A log that arrives later goes on counting. */
export function numberMembers(books: { fights: Fight[]; nameless?: true }[]) {
  const taken = new Set(numbers.values())
  const give = (id: string, n: number) => {
    numbers.set(id, n)
    taken.add(n)
  }
  // A report without names carries the numbers in its codes: 「治疗 07」 stays 「队员 07」.
  for (const b of books)
    if (b.nameless)
      for (const a of b.fights.flatMap((f) => f.actors)) {
        const code = a.kind === 'player' && !numbers.has(a.id) && /^\D+ (\d+)$/.exec(a.name)
        if (code && !taken.has(+code[1])) give(a.id, +code[1])
      }
  const fights = books.flatMap((b) => b.fights)
  fights.sort((a, b) => (a.started < b.started ? -1 : a.started > b.started ? 1 : 0))
  let last = Math.max(0, ...taken)
  for (const f of fights)
    for (const a of f.actors) if (a.kind === 'player' && !numbers.has(a.id)) give(a.id, ++last)
}

/** The numbers of these members. A group nobody has counted yet is counted by its own order. */
export function memberNumbers(ids: string[]) {
  let next = ids.some((id) => numbers.has(id)) ? Math.max(...numbers.values()) : 0
  return new Map(ids.map((id) => [id, numbers.get(id) ?? ++next]))
}

/** When the first own log replaces the sample, whose members would use up the first numbers. */
export function forgetMembers() {
  numbers.clear()
}
