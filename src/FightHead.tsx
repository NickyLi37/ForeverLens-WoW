import { EnemyPortrait } from './EnemyPortrait.tsx'
import { useNavStrip } from './NavStrip.tsx'
import { useMemo } from 'react'
import { ArrowLeft, ChevronLeft, ChevronRight, Clock3, Play } from 'lucide-react'
import { clock, dayOf, fightLength, fightName, resultName, type Roster } from './analysis.ts'
import { raidName } from './art.ts'
import type { RaidSection } from './feed.ts'
import { BossStrip, InstanceArt } from './InstanceBook.tsx'
import { language } from './locale.ts'
import type { Fight } from './model.ts'
import { supportEvents } from './playerStats.ts'
import { progressLine, progressNote, progressOf } from './progress.ts'
import { readChoices } from './counted.ts'
import { attemptsOf, besideAttempt, type Attempt } from './night.ts'
import { stepTo } from './stepTo.ts'

export type Section = RaidSection | 'loadout'
// Supplies and mana share a tab. Both keep a link of their own for the quick window.
const tabs: [Exclude<Section, 'mana'>, string, string][] = [
  ['damage', '伤害输出', 'Damage'],
  ['heal', '治疗', 'Healing'],
  ['taken', '承受伤害', 'Damage taken'],
  ['enemies', '敌人明细', 'Enemies'],
  ['casts', '施法时间线', 'Casts'],
  ['interrupt', '打断', 'Interrupts'],
  ['dispel', '驱散', 'Dispels'],
  ['death', '阵亡', 'Deaths'],
  ['aura', '增益与减益', 'Buffs & debuffs'],
  ['supplies', '补给与回蓝', 'Supplies & mana'],
  ['loadout', '装备天赋', 'Gear'],
]

function ReportTabs({
  r,
  section,
  open,
}: {
  r: Roster
  section: Section
  open: (section: Section) => void
}) {
  const en = language()
  const current = section === 'mana' ? 'supplies' : section
  const nav = useNavStrip<HTMLDivElement>(current + en)
  const counts = useMemo<Partial<Record<Section, number>>>(
    () => ({
      interrupt: supportEvents(r, 'interrupt').length,
      dispel: supportEvents(r, 'dispel').length,
      death: r.deaths.length,
    }),
    [r],
  )
  return (
    <div
      {...nav}
      className="record-tabs fl-tabs"
      role="tablist"
      aria-label={en ? 'Report sections' : '战报栏目'}
    >
      {tabs.map(([key, zh, us]) => (
        <button
          key={key}
          role="tab"
          id={'tab-' + key}
          className={key}
          aria-selected={key === current}
          aria-controls="report-page"
          tabIndex={key === current ? 0 : -1}
          onClick={() => {
            // Scrolled down, a shorter page would pull the strip away from the pointer.
            const page = document.getElementById('report-page')
            if (page)
              page.style.minHeight = window.scrollY
                ? innerHeight - page.getBoundingClientRect().top + 'px'
                : ''
            open(key)
          }}
        >
          {en ? us : zh}
          {counts[key] !== undefined && <b>{counts[key]}</b>}
        </button>
      ))}
    </div>
  )
}

/** Every try at this boss: a step back or forward, or any of them from the list. */
function Pulls({ f, tries, pick }: { f: Fight; tries: Attempt[]; pick: (id: string) => void }) {
  const en = language()
  const reached = useMemo(() => progressOf(tries.map((a) => a.fight)), [tries])
  const reset = en ? 'Suspected reset' : '疑似重置'
  const step = (by: -1 | 1, label: string) => {
    const to = besideAttempt(tries, f, by)
    return (
      <button title={label} aria-label={label} {...stepTo(to && (() => pick(to.id)))}>
        {by < 0 ? <ChevronLeft /> : <ChevronRight />}
      </button>
    )
  }
  const option = ({ fight: b, number }: Attempt) => {
    const p = reached.get(b.id)
    return (
      <option key={b.id} value={b.id} title={p && progressNote(p, en)}>
        {number ? (en ? 'Pull ' + number : '第 ' + number + ' 次') : reset}
        {'　' + resultName(b)}
        {'　' + (p ? progressLine(p, en) + '　' : '') + fightLength(b.duration) + '　'}
        {dayOf(b.started, 5)} {b.started.slice(11, 19)}
      </option>
    )
  }
  const evenings = [...new Set(tries.map((a) => a.evening))].map((night) =>
    tries.filter((a) => a.evening === night),
  )
  const { number, of } = tries.find((a) => a.fight === f)!
  return (
    <div className="pull-pager" role="group" aria-label={en ? 'Pulls of this boss' : '本首领的各次尝试'}>
      {step(-1, en ? 'Previous pull' : '上一次尝试')}
      <label className="pullPicker">
        {number ? (en ? 'Pull ' : '第 ') + number + ' / ' + of + (en ? '' : ' 次尝试') : reset}
        <select
          aria-label={en ? 'Choose a pull of this boss' : '切换本首领尝试'}
          value={f.id}
          disabled={tries.length < 2}
          onChange={(e) => pick(e.target.value)}
        >
          {/* Each evening counts from one. */}
          {evenings.length < 2
            ? tries.map(option)
            : evenings.map((list) => (
                <optgroup key={list[0].evening} label={dayOf(list[0].fight.started)}>
                  {list.map(option)}
                </optgroup>
              ))}
        </select>
      </label>
      {step(1, en ? 'Next pull' : '下一次尝试')}
    </div>
  )
}

/**
 * The fight and its tabs on one card. It stands above every page of a fight, and nothing in it
 * depends on the tab that is open, so the strip stays under the pointer.
 */
export function FightHead({
  f,
  r,
  all,
  pick,
  journal,
  demo,
  section,
  open,
  replay,
  compare,
  back,
  fromNight,
}: {
  f: Fight
  r: Roster
  all: Fight[]
  pick: (id: string) => void
  journal: (zone: string) => void
  demo: boolean
  /** The open tab. Pages of a fight that are no tab leave the strip out. */
  section?: Section
  open: (section: Section) => void
  /** Missing on the replay itself. */
  replay?: () => void
  compare?: () => void
  back?: () => void
  fromNight?: boolean
}) {
  const en = language()
  const tries = useMemo(() => attemptsOf(f, all, readChoices()), [f, all])
  const reach = useMemo(() => progressOf(tries.map((a) => a.fight)).get(f.id), [tries, f])
  const size = f.size || r.team.length
  return (
    <div className="fight-head">
      <div className="fight-bar">
        <div className="fight-art">
          <InstanceArt zone={raidName(f)} />
        </div>
        <span className="fight-face">
          <EnemyPortrait className="boss-image" fight={f} />
        </span>
        <div className="fight-title">
          <div>
            <div className="boss-name">
              <h1>{fightName(f)}</h1>
              <span className={'raid-result ' + f.result}>{resultName(f)}</span>
              {demo && <span className="demo-mark">{en ? 'Demo' : '演示'}</span>}
            </div>
            <div className="when">
              <span>
                {en
                  ? size + (size >= 10 ? '-player raid' : '-player party')
                  : size + (size >= 10 ? ' 人团队' : ' 人小队')}
              </span>
              <time title={dayOf(f.started) + ' ' + f.started.slice(11, 19)}>
                {dayOf(f.started, 5).replace('-', '/')} {f.started.slice(11, 16)}
              </time>
              <time title={clock(f.duration, true)}>
                <Clock3 />
                {fightLength(f.duration)}
              </time>
              {reach && (
                <span className="raid-reach" title={progressNote(reach, en)}>
                  {progressLine(reach, en)}
                </span>
              )}
              {compare && (
                <button className="pull-compare" onClick={compare}>
                  {en ? 'Compare with previous' : '和上一次对比'}
                  <ChevronRight />
                </button>
              )}
            </div>
          </div>
          <BossStrip f={f} all={all} pick={pick} journal={journal} />
        </div>
        {f.result !== 'pack' && <Pulls f={f} tries={tries} pick={pick} />}
        {back && (
          <button
            className="summary-back"
            title={fromNight ? undefined : en ? 'Back to details (Esc)' : '返回明细 (Esc)'}
            aria-keyshortcuts={fromNight ? undefined : 'Escape'}
            onClick={back}
          >
            <ArrowLeft />
            {!fromNight ? '返回明细' : en ? 'Back to daily summary' : '返回今日总结'}
          </button>
        )}
        {replay && (
          <button className="replay-cta" onClick={replay}>
            <Play />
            站位回放
          </button>
        )}
      </div>
      {section && <ReportTabs r={r} section={section} open={open} />}
    </div>
  )
}
