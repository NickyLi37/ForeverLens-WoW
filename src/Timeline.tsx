import { useId, useMemo, useState, useRef, useLayoutEffect } from 'react'
import {
  Activity,
  List,
  Wind,
  Zap,
  Eye,
  Mountain,
  Orbit,
  Flame,
  Skull,
  ShieldAlert,
  Waves,
} from 'lucide-react'
import { useModules } from './Modules.tsx'
import { spellIcon } from './art.ts'
import type { Replay } from './Battle.tsx'
import type { Fight, LogEvent, Metric } from './model.ts'
import { fmt, metrics, clock, labels, describe, statZero, type Roster } from './analysis.ts'
import { language } from './locale.ts'
import { fightPhases } from './phases.ts'
import { abilityName } from './abilityNames.ts'
import { crowdLabel, crowdNames, crowds } from './crowds.ts'
import { DeathList } from './DeathList.tsx'

const inks = {
  damage: 'var(--damage-stroke)',
  heal: 'var(--heal-stroke)',
  taken: 'var(--taken-stroke)',
}
const signal = (tone: string) =>
  'light-dark(color-mix(in srgb,' + tone + ' 40%,#10243c),' + tone + ')'
const colors = ['#82c5ec', '#f3a569', '#b89afa', '#65d1c1', '#c5d37d', '#e692c3']
type Lane = { title: string; events: LogEvent[]; tone: string; icon: typeof Wind }
const icons = [Wind, Zap, Eye, Mountain, Orbit, Flame, Waves]
function lanes(f: Fight, r: Roster) {
  const rows: Lane[] = []
  const spells =
    f.result === 'pack'
      ? f.events.filter(
          (e) =>
            !e.stackDown &&
            r.actors.get(e.src)?.kind === 'enemy' &&
            ['start', 'cast', 'debuff'].includes(e.kind),
        )
      : r.spells
  for (const e of spells) {
    let row = rows.find((s) => s.title === e.spell)
    if (!row) {
      row = {
        title: e.spell,
        events: [],
        tone: colors[rows.length % 6],
        icon: icons[rows.length % 7],
      }
      rows.push(row)
    }
    row.events.push(e)
  }
  for (const [kind, title, tone] of [
    ['interrupt', '打断', '#8cd3f8'],
    ['dispel', '驱散', '#58d0b0'],
    ['resurrect', '复活', '#d7e88a'],
  ] as const) {
    const events = r.tools.filter((e) => e.kind === kind)
    if (events.length) rows.push({ title, events, tone, icon: ShieldAlert })
  }
  if (r.deaths.length)
    rows.unshift({ title: '成员阵亡', events: r.deaths, tone: '#ff776e', icon: Skull })
  return rows
}
// The ID tells spells apart that share a name in the log's language.
const laneName = (title: string, e: LogEvent) =>
  e.spell === title ? abilityName(title, e.spellId) : title
function chart(f: Fight) {
  const step = Math.max(1, Math.ceil(f.duration / 240))
  const data = Array.from({ length: Math.max(1, Math.ceil(f.duration / step)) }, statZero)
  for (const e of f.events) {
    const index = Math.max(0, Math.min(data.length - 1, Math.floor(e.t / step)))
    const bucket = data[index]
    const span = Math.max(0.001, Math.min(step, f.duration - index * step))
    for (const m of metrics) if (e[m]) bucket[m] += (e.amount || 0) / span
  }
  const max = Math.max(1, ...data.flatMap(Object.values))
  const paths = metrics.map((m) => {
    const y = (i: number) => 72 - (data[i][m] / max) * 66
    const x = (i: number) => 1000 * Math.min(1, ((i + 0.5) * step) / Math.max(0.001, f.duration))
    let d = 'M0 ' + y(0)
    for (let i = 0; i < data.length; i++) {
      const half = (x(i) + x(i - 1)) / 2
      d +=
        ' C' +
        half +
        ' ' +
        y(Math.max(0, i - 1)) +
        ' ' +
        half +
        ' ' +
        y(i) +
        ' ' +
        x(i) +
        ' ' +
        y(i)
    }
    return d + ' L1000 ' + y(data.length - 1)
  })
  return { step, paths, data, max }
}
// Rough width of a phase name at the band's 12px type, to decide what fits in a segment.
// A Han character is about twice a Latin one. Erring wide only hides the start time sooner.
const wide = (text: string) =>
  [...text].reduce((n, c) => n + (c.codePointAt(0)! > 0x2e7f ? 12.2 : 6.9), 0)
function lasting(seconds: number, en: boolean) {
  const whole = Math.max(1, Math.round(seconds))
  const parts = [Math.floor(whole / 60), whole % 60]
  const units = en ? [' min', ' s'] : [' 分', ' 秒']
  return parts
    .map((n, i) => (n || (i && !parts[0]) ? n + units[i] : ''))
    .filter(Boolean)
    .join(' ')
}

export function Timeline({
  f,
  r,
  t,
  seek,
  details,
  death,
}: Replay & { details: () => void; death: (e: LogEvent) => void }) {
  const dur = Math.max(0.001, f.duration)
  const rows = useMemo(() => lanes(f, r), [f, r])
  const { step, paths, data, max } = useMemo(() => chart(f), [f])
  const [muted, mute] = useState<Metric[]>([])
  const dragging = useRef(false)
  const [hover, tip] = useState<number | null>(null)
  const en = language()
  const { guide } = useModules()
  const stages = useMemo(() => (guide ? fightPhases(f) : undefined), [guide, f])
  const [shown, show] = useState<{ i: number; up: boolean } | null>(null)
  const tipId = useId()
  const reveal = (i: number) => (e: React.SyntheticEvent<HTMLElement>) => {
    // The band often sits at the bottom edge of the window: open towards the side with room.
    const box = e.currentTarget.getBoundingClientRect()
    const below = window.innerHeight - box.bottom
    show({ i, up: below < 230 && box.top > below })
  }
  const axis = useRef<HTMLDivElement>(null)
  const [axisWidth, measure] = useState(0)
  useLayoutEffect(() => {
    const observer = new ResizeObserver(([entry]) => measure(entry.contentRect.width))
    observer.observe(axis.current!)
    return () => observer.disconnect()
  }, [])
  // Label density follows the available plot, including when the rail is
  // expanded. Reserve room for the true end time even on short attempts.
  const intervals = Math.max(1, Math.min(11, Math.floor(axisWidth / 66)))
  const spacing =
    [1, 2, 3, 5, 10, 15, 20, 30, 60, 120, 300].find((n) => dur / n <= intervals) ||
    Math.ceil(dur / intervals)
  const ticks = Array.from({ length: Math.ceil(dur / spacing) }, (_, i) => i * spacing)
    .filter((n) => !n || ((dur - n) * axisWidth) / dur >= 60)
    .concat(dur)
  const when = (e: React.PointerEvent<HTMLDivElement> | React.MouseEvent<HTMLDivElement>) => {
    const box = e.currentTarget.getBoundingClientRect()
    return dur * Math.max(0, Math.min(1, (e.clientX - box.left) / box.width))
  }
  const falls = useMemo(() => crowds(r.deaths, dur, axisWidth), [r, dur, axisWidth])
  const [open, unfold] = useState<{ list: LogEvent[]; mark: HTMLElement }>()
  const actions = useRef({ seek, death })
  actions.current = { seek, death }
  // Spell and death pins can number in the hundreds. Advancing the playhead
  // only needs to update the cursor and ruler, not rebuild every button.
  const lanesView = useMemo(
    () =>
      rows.map(({ events, tone }, i) => (
        <div className="lane" key={i}>
          {(events === r.deaths ? falls : events.map((e) => [e])).map((list, j) => {
            const [e] = list
            const many = list.length > 1
            const next = events[j + 1]
            // As easy to hit as its neighbours leave room for.
            const room = Math.min(e.t - (events[j - 1]?.t ?? -dur), (next?.t ?? 2 * dur) - e.t)
            const bar =
              e.kind === 'start' &&
              next?.kind === 'cast' &&
              next.t - e.t <= 15 &&
              e.src === next.src
            const title = clock(e.t, true) + '  ' + describe(e, r)
            return (
              <button
                key={j}
                title={many ? crowdNames(list, r) : title}
                aria-label={many ? crowdLabel(list) : title}
                aria-haspopup={many || undefined}
                className={'pin ' + e.kind + (many ? ' is-crowd' : '')}
                style={
                  {
                    '--hit': Math.max(14, Math.min(24, (room * axisWidth) / dur)) + 'px',
                    color: signal(tone),
                    left: (e.t / dur) * 100 + '%',
                    width: bar ? ((next.t - e.t) / dur) * 100 + '%' : undefined,
                  } as React.CSSProperties
                }
                onClick={(ev) => {
                  ev.stopPropagation()
                  if (many) return unfold({ list, mark: ev.currentTarget })
                  actions.current.seek(e.t)
                  if (e.kind === 'death') actions.current.death(e)
                }}
              >
                {many ? <b>{list.length}</b> : e.kind === 'death' && <Skull />}
              </button>
            )
          })}
        </div>
      )),
    [rows, r, dur, falls, axisWidth],
  )
  const point = hover === null ? null : data[Math.min(data.length - 1, Math.floor(hover / step))]
  return (
    <section className="panel timeline">
      <div className="panelhead">
        <h2>
          <Activity />
          {f.result === 'pack' ? '小怪时间轴' : '首领时间轴'}
        </h2>
        <div className="legends">
          {metrics.map((m) => (
            <button
              key={m}
              aria-pressed={!muted.includes(m)}
              onClick={() => mute(muted.includes(m) ? muted.filter((v) => v !== m) : [...muted, m])}
            >
              <i style={{ background: inks[m] }} />
              {labels[m]}
            </button>
          ))}
        </div>
        <div className="grow" />
        <button className="more" onClick={details}>
          <List />
          事件明细
        </button>
      </div>
      <div className="axisGrid">
        <div className="axisLeft">
          <div className="rulerTitle">技能 / 事件</div>
          {stages && <div className="phaseTitle">{en ? 'Guide phases' : '攻略阶段'}</div>}
          <div className="graphTitle">
            <span>团队每秒</span>
            <small>峰值 {fmt(max)}</small>
          </div>
          {rows.map(({ title, events, tone, icon: Icon }, i) => (
            <div className="laneLabel" key={i} title={laneName(title, events[0])}>
              <i
                style={{
                  color: signal(tone),
                  background: 'color-mix(in srgb,' + signal(tone) + ' 9%,transparent)',
                }}
              >
                {spellIcon(events[0].spellId, events[0].spell) &&
                !['interrupt', 'dispel', 'resurrect'].includes(events[0].kind) ? (
                  <img alt="" src={spellIcon(events[0].spellId, events[0].spell)} />
                ) : (
                  <Icon />
                )}
              </i>
              <span>{laneName(title, events[0])}</span>
              <small>{events.length}</small>
            </div>
          ))}
        </div>
        <div
          className="axis"
          ref={axis}
          onPointerDown={(e) => {
            if (e.button !== 0 || (e.target as HTMLElement).closest('.pin,.phase')) return
            e.currentTarget.setPointerCapture(e.pointerId)
            dragging.current = true
            tip(when(e))
            seek(when(e))
          }}
          onPointerMove={(e) => {
            tip(when(e))
            if (dragging.current) seek(when(e))
          }}
          onPointerUp={(e) => {
            if (dragging.current) seek(when(e))
            dragging.current = false
          }}
          onPointerCancel={() => {
            dragging.current = false
            tip(null)
          }}
          onPointerLeave={() => tip(null)}
        >
          <div className="ruler">
            {ticks.map((v, i) => (
              <span
                key={i}
                style={{
                  left: (v / dur) * 100 + '%',
                  opacity: (Math.abs(v - t) * axisWidth) / dur < 43 ? 0 : 1,
                }}
              >
                {clock(v)}
              </span>
            ))}
          </div>
          {ticks.map((v, i) => (
            <div className="guide" key={i} style={{ left: (v / dur) * 100 + '%' }} />
          ))}
          {stages?.spans.slice(1).map((s, i) => (
            <div
              key={i}
              className={'phaseEdge' + (s.approx ? ' approx' : '')}
              data-tone={s.index % 4}
              style={{ left: (s.start / dur) * 100 + '%' }}
            />
          ))}
          {stages && (
            <div
              className="phaseBand"
              onPointerMove={(e) => {
                // The band has its own tooltip. Keep the per-second readout out of its way.
                e.stopPropagation()
                tip(null)
              }}
            >
              {stages.spans.map((s, i) => {
                const name = stages.phases[s.index].name[+en]
                const width = ((s.end - s.start) / dur) * axisWidth
                const label = wide(name)
                // What the edge, the number and the padding leave for the name.
                const room = width - 29
                const from = (s.approx ? '≈' : '') + clock(s.start)
                return (
                  <button
                    key={i}
                    className={
                      'phase' +
                      (s.approx ? ' approx' : '') +
                      (t >= s.start && (t < s.end || i === stages.spans.length - 1) ? ' now' : '')
                    }
                    data-tone={s.index % 4}
                    aria-label={
                      (en ? 'Phase ' : '阶段 ') +
                      (s.index + 1) +
                      (en ? ': ' : '：') +
                      name +
                      (en ? ', from ' : '，开始于 ') +
                      from
                    }
                    aria-describedby={shown?.i === i ? tipId : undefined}
                    style={{
                      left: (s.start / dur) * 100 + '%',
                      width: ((s.end - s.start) / dur) * 100 + '%',
                    }}
                    onPointerEnter={reveal(i)}
                    onPointerLeave={() => show(null)}
                    onFocus={reveal(i)}
                    onBlur={() => show(null)}
                    onClick={(e) => {
                      e.stopPropagation()
                      seek(s.start)
                    }}
                  >
                    {width >= 22 && <b>{s.index + 1}</b>}
                    {room >= Math.min(label, 28) && (
                      <span className={label > room ? 'cut' : undefined} data-raw="guide">
                        {name}
                      </span>
                    )}
                    {room >= label + (s.approx ? 52 : 44) && <time>{from}</time>}
                  </button>
                )
              })}
            </div>
          )}
          <svg className="graph" viewBox="0 0 1000 76" preserveAspectRatio="none">
            {metrics.map((m, i) =>
              muted.includes(m) ? null : (
                <g key={m}>
                  <defs>
                    <linearGradient id={m} x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor={inks[m]} stopOpacity=".32" />
                      <stop offset="100%" stopColor={inks[m]} stopOpacity=".025" />
                    </linearGradient>
                  </defs>
                  <path d={paths[i] + ' V76 H0 Z'} fill={'url(#' + m + ')'} />
                  <path
                    d={paths[i]}
                    vectorEffect="non-scaling-stroke"
                    fill="none"
                    stroke={inks[m]}
                    strokeWidth="1.65"
                  />
                </g>
              ),
            )}
          </svg>
          {lanesView}
          <div className="cursor" style={{ left: (t / dur) * 100 + '%' }}>
            <time
              style={{
                transform:
                  ((dur - t) * axisWidth) / dur < 26
                    ? 'translateX(-100%)'
                    : (t * axisWidth) / dur < 26
                      ? 'none'
                      : undefined,
              }}
            >
              {clock(t)}
            </time>
          </div>
          {shown &&
            stages?.spans[shown.i] &&
            (() => {
              const s = stages.spans[shown.i]
              const p = stages.phases[s.index]
              const width = Math.min(360, axisWidth)
              // The end of a segment is as certain as the start of the next one.
              const ends = !!stages.spans[shown.i + 1]?.approx
              return (
                <div
                  className={'phaseTip' + (shown.up ? ' up' : '')}
                  id={tipId}
                  role="tooltip"
                  data-tone={s.index % 4}
                  style={{
                    width,
                    left: Math.max(0, Math.min((s.start / dur) * axisWidth, axisWidth - width)),
                  }}
                >
                  <b data-raw="guide">
                    <i>{s.index + 1}</i>
                    {p.name[+en]}
                  </b>
                  <time>
                    {(s.approx ? '≈' : '') + clock(s.start)} – {(ends ? '≈' : '') + clock(s.end)}
                    {s.approx || ends
                      ? en
                        ? ' · lasts about '
                        : ' · 持续约 '
                      : en
                        ? ' · lasts '
                        : ' · 持续 '}
                    {lasting(s.end - s.start, en)}
                  </time>
                  <p data-raw="guide">{p.text[+en]}</p>
                  {(s.approx || ends) && (
                    <small>
                      {en
                        ? '≈ marks a time estimated from the guide.'
                        : '≈ 是按攻略估算的时间'}
                    </small>
                  )}
                </div>
              )
            })()}
          {hover !== null && point && (
            <div className="hoverline" style={{ left: (hover / dur) * 100 + '%' }}>
              <span style={hover / dur > 0.6 ? { right: 6 } : { left: 6 }}>
                {clock(hover, true)} · {step} 秒均值
                {metrics.map((m) => (
                  <b key={m} style={{ color: inks[m] }}>
                    {labels[m]}　{fmt(point[m])}
                  </b>
                ))}
              </span>
            </div>
          )}
        </div>
      </div>
      {open && (
        <DeathList
          {...open}
          r={r}
          pick={(e) => {
            seek(e.t)
            death(e)
          }}
          close={() => unfold(undefined)}
        />
      )}
      <div className="axisNote">
        <span>
          <i className="key start" />
          开始读条
        </span>
        <span>
          <i className="key cast" />
          成功施放
        </span>
        <span>
          <i className="key debuff" />
          施加减益
        </span>
        <span className="grow" />
        {!rows.length && '未记录到首领技能或关键事件'}
      </div>
    </section>
  )
}
