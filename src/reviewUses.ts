import type { LogEvent } from './model.ts'
import type { Cause, Finding } from './reviewRules.ts'

/** Hits of one ability that follow each other within these seconds come from one use of it. */
const together = 2
/** A breath takes a few seconds to cross the room. What comes later is another use. */
const longest = 6
/** Each of these is one thing already: a cast, a hit on the whole group, a death. */
const single: Cause[] = ['interrupt', 'raid', 'death']

/** One use of an ability with everything the review found about it, in the order of the log. */
export type Use = { kind: Cause; items: Finding[] }

export function usesOf(issues: Finding[]): Use[] {
  const uses: Use[] = []
  const latest = new Map<string, Use>()
  for (const issue of issues) {
    const { kind, event } = issue
    const key = kind + '|' + (event.spellId || event.spell)
    const use = latest.get(key)
    if (
      use &&
      !single.includes(kind) &&
      event.t - use.items.at(-1)!.event.t <= together &&
      event.t - use.items[0].event.t <= longest
    )
      use.items.push(issue)
    else {
      const fresh = { kind, items: [issue] }
      uses.push(fresh)
      latest.set(key, fresh)
    }
  }
  return uses
}

const unique = <T>(rows: T[]) => [...new Set(rows)]
/** What the log links to this use. */
export const lossesOf = (use: Use) => unique(use.items.flatMap((i) => i.deaths))
/** Whom it hit. Of a splash these are the others, not the ones who carried it. */
export const peopleOf = ({ kind, items }: Use) =>
  unique(items.flatMap((i) => (kind === 'spread' || !i.focus ? i.affected : i.focus)))

/** The rows of the list. Without a kind it leaves out the deaths that another row tells already. */
export function reviewRows(issues: Finding[], kind: Cause | '' = '', linked = false): Use[] {
  const uses = usesOf(issues).filter((use) => !linked || lossesOf(use).length)
  if (kind) return uses.filter((use) => use.kind === kind)
  const told = new Set<LogEvent>(uses.filter((use) => use.kind !== 'death').flatMap(lossesOf))
  return uses.filter((use) => use.kind !== 'death' || !told.has(use.items[0].event))
}
