import { useMemo } from 'react'
import { clock } from './analysis.ts'
import { language } from './locale.ts'
import type { Fight } from './model.ts'
import { Strip } from './NavStrip.tsx'
import { phaseRanges } from './phases.ts'

/** The phases of this pull as buttons that limit a page to one of them. A second click takes the
 *  limit off again. Nothing for a fight without phases. */
export function PhasePicks({
  f,
  from,
  to,
  pick,
}: {
  f: Fight
  from: number
  to: number
  pick: (from: number, to: number) => void
}) {
  const en = language()
  const ranges = useMemo(() => phaseRanges(f), [f])
  if (!ranges.length) return null
  return (
    <Strip
      active={f.id + from + '–' + to + en}
      className="fl-filter an-phases"
      role="group"
      aria-label={en ? 'Phases' : '阶段'}
    >
      {ranges.map((p, i) => {
        const on = p.from === from && p.to === to
        return (
          <button
            key={i}
            aria-pressed={on}
            title={(p.approx ? '≈' : '') + clock(p.from) + '–' + clock(p.to)}
            onClick={() => (on ? pick(0, f.duration) : pick(p.from, p.to))}
          >
            {p.approx && <i>≈</i>}
            {p.name[+en]}
          </button>
        )
      })}
    </Strip>
  )
}
