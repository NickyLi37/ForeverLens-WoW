import { roster, type Roster } from './analysis.ts'
import type { Fight } from './model.ts'
import { deathPacket } from './playerStats.ts'
import {
  adviceText,
  causeOf,
  collapse,
  isSacrifice,
  meleeNote,
  reviewFight,
  skillName,
  tallyText,
  visibleFinalHit,
} from './reviewRules.ts'

/**
 * What a failed pull died to. The review, the quick view and the pictures all say it from here, so
 * that they agree. The first run of deaths decides a wipe. Without one the first death stands for it.
 */
export function conclusion(f: Fight, r: Roster, en: boolean, review = reviewFight(f, r)) {
  const { cause, issues, packets } = review
  if (!cause) return
  const lone = !cause.cluster.length
  const first = lone ? [cause.first] : cause.cluster
  const shared = causeOf(cause)
  const fatal = shared?.hits ?? (lone ? first.flatMap((d) => visibleFinalHit(d) || []) : [])
  const answer =
    issues.find((i) => i.hits.some((h) => fatal.includes(h))) ||
    issues.find((i) => i.kind === 'death' && i.evidence.some((h) => fatal.includes(h)))
  const earlier = packets.slice(0, packets.indexOf(first[0])).filter((d) => !isSacrifice(d))
  return {
    /** The deaths it speaks of. */
    first,
    from: first[0].death.t,
    to: first.at(-1)!.death.t,
    count: first.length,
    lone,
    /** How many members had died before that, and when the first of them did. */
    before: new Set(earlier.map((d) => d.death.dst)).size,
    earliest: cause.first.death.t,
    /** What most of them died to, by its last hit. */
    killer: fatal.length
      ? { hit: fatal[0], spell: skillName(fatal[0], en), count: fatal.length }
      : undefined,
    /** Set when the killer comes from all deaths before half of the group was down, because the
     * first run had none in common: 「半数倒下前 5 次阵亡，4 次死于」. The ability follows. */
    tally: cause.tally && tallyText(cause.tally, en),
    /** What to do about it, to the whole team. For a death by melee, how it came to that. */
    advice:
      answer &&
      (adviceText({ ...answer, focus: undefined }, f, en) || meleeNote(answer, f, r, en)),
  }
}
export type Conclusion = NonNullable<ReturnType<typeof conclusion>>
/** When the first members of a failed pull fell close together, to compare it with another one. */
export function clusterTime(f: Fight) {
  const r = roster(f, true)
  return collapse(f, r, r.deaths.map((e) => deathPacket(f, e)))?.cluster[0]?.death.t
}
