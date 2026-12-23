import type { Roster } from './analysis.ts'
import type { LogEvent } from './model.ts'

/** Opens the replay. `follow` keeps the camera on a unit, `play` starts it. */
export type Seek = (time: number, follow?: string, play?: boolean) => void
/** Seconds shown before a death. */
export const runUp = 6
export function watchDeath(seek: Seek, r: Roster, e: LogEvent) {
  const who = r.actors.get(e.dst)
  const member = who?.kind === 'player' && who.samples.length > 0
  seek(Math.max(0, e.t - runUp), member ? e.dst : undefined, true)
}
