// The gear list of whoever wrote the log, for the crown on the loot page.
import { best, type BestProfile } from './best.ts'
import { talentBuild } from './loadout.ts'
import type { Fight } from './model.ts'
import { memberRole } from './nameless.ts'

/**
 * Only boss fights carry talents. On trash the last fight of the same player answers, and without an
 * open fight the last one of all. Where the log does not name its recorder, nothing is guessed.
 */
export function ownList(all: Fight[], current?: Fight): BestProfile | undefined {
  const later = [...all]
    .filter((f) => f.recorder && (!current?.recorder || f.recorder === current.recorder))
    .sort((a, b) => b.started.localeCompare(a.started))
  for (const f of current?.recorder ? [current, ...later] : later) {
    const me = f.actors.find((a) => a.id === f.recorder)
    const build = me && talentBuild(me)
    if (!me || !build?.total) continue
    const lists = best.sets.filter((set) => set.tree === me.spec && set.tab === build.main)
    // Cat and bear share a tree. Who took the enemies' swings was the bear.
    const role = lists.length > 1 && memberRole(f, me.id) === 'tank' ? 'tank' : 'damage'
    return lists.length > 1 ? lists.find((set) => set.role === role) : lists[0]
  }
}
