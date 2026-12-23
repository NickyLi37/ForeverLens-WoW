// Drop chances in percent. scripts/odds.mjs makes the table, docs/LOOT.md says how.
import table from './gear/odds.json' with { type: 'json' }
export type BossOdds = {
  /** The chance every piece of gear shares, and the one for any of the shared recipes. */
  gear?: number
  recipe?: number
  pattern?: number
  /** Collection sizes, not per-item trials; a chest can be incomplete. */
  uncertain?: boolean
  rolls?: number
  opened?: number
  /** An item's own chance. `null`: it differs from the shared one, but nobody knows by how much. */
  items?: Record<number, number | null>
}
export const odds = table as unknown as { licence: string; bosses: Record<number, BossOdds> }
export function chance(boss: BossOdds | undefined, id: number, gear: boolean) {
  const own = boss?.items?.[id]
  return own === undefined ? (gear ? boss?.gear : undefined) : (own ?? undefined)
}
/** Whole percent, one decimal below one. The addon rounds the same way. */
export const percent = (value: number) => (value < 0.95 || (value > 99 && value < 100) ? value.toFixed(1) : Math.round(value)) + '%'
