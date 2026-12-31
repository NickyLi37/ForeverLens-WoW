import { useMemo } from 'react'
import { ChevronRight, Play, Skull } from 'lucide-react'
import { AbilityIcon } from './Ability.tsx'
import { clock, dayOf, type Roster } from './analysis.ts'
import { clusterTime, type Conclusion } from './conclusion.ts'
import { language } from './locale.ts'
import type { Fight } from './model.ts'
import { earlierTonight } from './night.ts'
import { progressOf, progressText } from './progress.ts'
import { runUp, type Seek } from './watch.ts'

/** The first line of a conclusion: who fell before, when it began, how many fell and to what. The
 * overview and the review have it in the same words. `every` counts all deaths of the pull. */
export function WipeLine({ told, every }: { told: Conclusion; every: number }) {
  const en = language()
  const { from, to, count, lone, before, earliest, killer, tally } = told
  return (
    <h2 className="wipe-line" data-lone={lone || undefined}>
      {before > 0 && (
        <small>
          {en
            ? before + ' died before · ' + (before > 1 ? 'first at ' : '') + clock(earliest)
            : '此前 ' + before + ' 人阵亡 · ' + (before > 1 ? '最早 ' : '') + clock(earliest)}
        </small>
      )}
      <span>
        <time>{[...new Set([clock(from), clock(to)])].join('–')}</time>
        {' · '}
        {lone && every > 1
          ? en ? 'First death' : '最先阵亡'
          : en ? count + ' died' : count + ' 人阵亡'}
      </span>
      {killer && (
        <span>
          <small>
            {tally ?? (lone ? (en ? 'killed by' : '死于') : killer.count + (en ? ' to' : ' 人死于'))}
          </small>
          <AbilityIcon id={killer.hit.spellId} name={killer.hit.spell} kind="damage" size={18} />
          {killer.spell}
        </span>
      )}
    </h2>
  )
}

/** A wipe in two lines above everything else about it: when it began, how many fell and to what,
 * then what to do about it. Beside them how far the attempt before came, and the way to more. */
export function WipeNote({ told, f, r, all, before, deaths, review, seek }: {
  told: Conclusion
  f: Fight
  r: Roster
  all: Fight[]
  /** The attempt it is compared with. */
  before?: Fight
  deaths: (time: number) => void
  review: () => void
  seek: Seek
}) {
  const en = language()
  const { from, lone, advice } = told
  const last = useMemo(() => {
    if (!before || before.result === 'kill') return []
    const cluster = clusterTime(before)
    const reach = progressOf(all.filter((x) => x.encounter === f.encounter)).get(before.id)
    const { label = '', who = '', value = '' } = reach ? progressText({ ...reach, closest: false }, en) : {}
    return [
      cluster !== undefined && (en ? 'death cluster ' : '集中减员 ') + clock(cluster),
      [en ? label.toLowerCase() : label, who, value].filter(Boolean).join(' '),
    ].filter(Boolean)
  }, [before, f, all, en])
  // A pull of another evening is told with its day.
  const day = useMemo(
    () => (before && !earlierTonight(f, all).includes(before) ? dayOf(before.started, 5) : ''),
    [before, f, all],
  )
  const every = r.deaths.length
  return (
    <section className="wipe-note" data-lone={lone || undefined} aria-label={en ? 'Cause of the wipe' : '团灭原因'}>
      <Skull />
      <WipeLine told={told} every={every} />
      <div>
        <button className="fl-link" onClick={() => deaths(from)}>
          {en
            ? every > 1 ? 'All ' + every + ' deaths' : 'Death'
            : every > 1 ? '全部 ' + every + ' 次阵亡' : '阵亡经过'}
          <ChevronRight />
        </button>
        <button className="fl-link" onClick={review}>
          {en ? 'Review' : '机制复盘'}
          <ChevronRight />
        </button>
        <button className="fl-link" onClick={() => seek(Math.max(0, from - runUp), undefined, true)}>
          <Play />
          {en ? 'Replay' : '回放'}
        </button>
      </div>
      {advice && <p title={advice}>{advice}</p>}
      {last.length > 0 && (
        <small className="wipe-last">
          {en ? 'Previous' + (day && ', ' + day) + ': ' : '上一次 ' + (day && day + ' ')}
          {last.join(' · ')}
        </small>
      )}
    </section>
  )
}
