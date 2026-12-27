import { Check, Target, X } from 'lucide-react'
import { fightLength } from './analysis.ts'
import type { NightBoss, NightPull } from './night.ts'
import { progressNote } from './progress.ts'

type Outcome = NightBoss['state']
export const outcomes = {
  kill: { Icon: Check, zh: '击杀', en: 'Killed', pull: 'Kill' },
  wipe: { Icon: X, zh: '未击杀', en: 'Not killed', pull: 'Wipe' },
  partial: { Icon: Target, zh: '未结束', en: 'Incomplete', pull: 'Incomplete' },
}
export const inferred = (en: boolean) => (en ? ' (inferred)' : '（推定）')

/** One pull, drawn the same on the lane, in the tables and in the legend. A kill is solid, or
 * hollow when only the deaths of the bosses tell of it. Any other fills up as far as it got. */
export function Mark({
  result,
  guess,
  reach,
  check,
}: {
  result: Outcome
  guess?: boolean
  reach?: number
  check?: boolean
}) {
  return (
    <i className="nt-mark" data-result={result} data-guess={guess ? '' : undefined}>
      {result === 'kill' ? (
        check && <Check />
      ) : (
        <i
          data-unknown={reach === undefined ? '' : undefined}
          style={reach === undefined ? undefined : { height: 100 * reach + '%' }}
        />
      )}
    </i>
  )
}
export const PullMark = ({ pull: { fight, reach }, check }: { pull: NightPull; check?: boolean }) => (
  <Mark
    result={fight.result as Outcome}
    guess={fight.inferred}
    reach={reach && 1 - reach.rest / reach.of}
    check={check}
  />
)

/** What the button of a pull says, for example 「第 13 次 · 未击杀 · 03:14 · 首领最低 14.0%」. */
export function pullLabel({ fight, reach }: NightPull, number: number, en: boolean) {
  const { zh, pull } = outcomes[fight.result as Outcome]
  return [
    en ? 'Pull ' + number : '第 ' + number + ' 次',
    (en ? pull : zh) + (fight.inferred ? inferred(en) : ''),
    fightLength(fight.duration, en),
    ...(reach ? [progressNote(reach, en)] : []),
  ].join(' · ')
}
