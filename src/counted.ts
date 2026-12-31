import { resultName, suspectedReset } from './analysis.ts'
import { recordOf } from './attempts.ts'
import type { Fight } from './model.ts'

// A pull that was reset at once stays out of the daily summary until somebody counts it. The
// choice is kept on this computer and by time, so that it outlasts another import of the log.
const key = 'foreverlens.countedPulls'
export type Choices = ReadonlyMap<string, boolean>
// What was chosen where the browser keeps nothing. It lasts as long as the page.
let unsaved: Choices = new Map()

/** Stays the same whatever the file is called, in any order of the logs, without any name. */
export const resetKey = (f: Fight) => [recordOf(f).started, f.encounter, f.duration].join('|')

export function readChoices(): Choices {
  try {
    const value = JSON.parse(localStorage.getItem(key) || '{}')
    // Earlier builds wrote a list of the counted ones.
    return new Map(
      Array.isArray(value)
        ? value.map((k) => [String(k), true] as const)
        : Object.entries(value).map(([k, counted]) => [k, !!counted] as const),
    )
  } catch {
    // Storage may be disabled for an offline report.
    return unsaved
  }
}
/** Clearing the saved logs leaves no trace of their times either. */
export function forgetChoices() {
  try {
    localStorage.removeItem(key)
  } catch {
    unsaved = new Map()
  }
}
/** What was chosen here goes before what a saved report brought along. */
export const isCounted = (f: Fight, choices: Choices) =>
  choices.get(resetKey(f)) ?? !!f.counted

/** A pull that was reset at once and that nobody counted. It has no number and no place in a total. */
export const isReset = (f: Fight, choices: Choices = readChoices()) =>
  suspectedReset(f) && !isCounted(f, choices)
/** What a list of fights calls this one. */
export const outcomeName = (f: Fight, choices?: Choices) =>
  isReset(f, choices) ? '疑似重置' : resultName(f)

/** The choices once this pull has changed sides. Only what differs from the report is kept. */
export function changeSides(f: Fight, choices: Choices): Choices {
  const next = new Map(choices)
  const counted = !isCounted(f, choices)
  if (counted === !!f.counted) next.delete(resetKey(f))
  else next.set(resetKey(f), counted)
  try {
    localStorage.setItem(key, JSON.stringify(Object.fromEntries(next)))
  } catch {
    unsaved = next
  }
  return next
}
/** `copy` is what a saved report writes for the pull. Its readers see the numbers of the sender. */
export const withChoice = (f: Fight, copy: Fight, choices: Choices): Fight => ({
  ...copy,
  counted: (suspectedReset(f) && isCounted(f, choices)) || undefined,
})
