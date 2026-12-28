import { useLayoutEffect, useMemo, useRef, useState } from 'react'
import { Droplet, Play, Skull } from 'lucide-react'
import { clock, fmt } from './analysis.ts'
import { language } from './locale.ts'
import { manaIcon, manaName, type ManaMember } from './mana.ts'
import {
  longest,
  manaOverflows,
  manaSeries,
  manaShare,
  manaUses,
  markAxis,
  nearestMana,
  type ManaMark,
  type ManaPoint,
} from './manaCurve.ts'
import { manaTerms } from './manaTerms.ts'
import type { Fight, ManaGain } from './model.ts'
import { deathTimeline } from './scene.ts'
import type { Seek } from './watch.ts'

export function ManaIcon({ id, name }: { id: number; name: string }) {
  const src = manaIcon(id, name)
  return src ? <img src={src} alt="" draggable={false} /> : <Droplet />
}

// The lane that names the buffs, the plot, and below it the uses and the time.
const lane = 18
const height = 100
const axis = 36
const foot = lane + height
const steps = [1, 2, 5, 10, 15, 30, 60, 120, 300, 600, 900, 1800, 3600]

type Pick = { t: number; sample?: ManaPoint; gain?: ManaGain }

export function ManaCurve({ f, row, spell, seek }: { f: Fight; row: ManaMember; spell: number; seek: Seek }) {
  const en = language()
  const { actor, buffs } = row
  const deaths = useMemo(() => deathTimeline(f).get(actor.id) ?? [], [f, actor])
  const { points, breaks, low } = useMemo(() => manaSeries(f, actor, deaths), [f, actor, deaths])
  const [all, showAll] = useState(false)
  const visible = useMemo(() => (low ? manaUses(row, low.cap, spell) : []), [row, low, spell])
  const uses = useMemo(() => (low && all && !spell ? manaUses(row, low.cap, 0, true) : visible), [row, low, spell, visible, all])
  const hidden = spell ? 0 : row.sources.reduce((n, s) => n + s.events.length, 0) - visible.length
  const [choice, select] = useState<Pick>()
  const [overflow, showOverflow] = useState(false)
  const [width, resize] = useState(560)
  const plot = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const box = plot.current
    if (!box) return
    const observer = new ResizeObserver(([entry]) => {
      if (entry.contentRect.width) resize(Math.round(entry.contentRect.width))
    })
    observer.observe(box)
    return () => observer.disconnect()
  }, [!low])
  if (!low) return null
  const duration = Math.max(0.001, f.duration)
  const x = (t: number) => axis + (t / duration) * (width - axis)
  const y = (s: ManaPoint) => lane + height * (1 - s.power / s.cap)
  const near = (t: number): Pick => {
    const sample = nearestMana(points, t)
    return Math.abs(sample.t - t) > longest ? { t } : { t, sample }
  }
  const picked = choice && (!choice.gain || uses.includes(choice.gain)) ? choice : { t: low.t, sample: low }
  const { sample, gain } = picked
  const named = (g: ManaGain) => manaName({ id: g.spellId, name: g.spell }, actor)
  const name = gain ? named(gain) : sample === low ? manaTerms.lowest[+en] : en ? 'Sample' : '采样'

  const step = steps.find((s) => (s * (width - axis)) / duration >= 60) ?? Math.ceil(duration / 4)
  const ticks: number[] = []
  // The last label is the end of the fight. A tick beside it stays unnamed.
  for (let t = step; x(t) < width - 54; t += step) ticks.push(t)

  const ends = (i: number) => !points[i + 1] || points[i + 1].start
  // The readings of a single cast are too close together to be seen as a line.
  const dots: ManaPoint[] = []
  for (let i = 0, from = 0; i < points.length; i++) {
    if (points[i].start) from = x(points[i].t)
    if (ends(i) && x(points[i].t) - from < 3) dots.push(points[i])
  }
  const drawn = (area: boolean) =>
    points
      .map((s, i) => {
        const [left, top] = [x(s.t).toFixed(1), y(s).toFixed(1)]
        return (
          (s.start ? (area ? `M${left},${foot}V${top}` : `M${left},${top}`) : `L${left},${top}`) +
          (area && ends(i) ? `V${foot}Z` : '')
        )
      })
      .join('')

  const bands = buffs
    .flatMap((buff) => buff.spans.map((span) => ({ buff, from: x(span.first), to: x(span.last), span })))
    .sort((a, b) => a.from - b.from)
  // A label ends where the next one or a death begins.
  const stops = [...bands.map((b) => b.from), ...deaths.map(({ t }) => x(t) - 8), width + 6]
  const room = (from: number) => Math.min(...stops.filter((at) => at > from)) - from - 6

  const marks = markAxis(uses, x)
  const cycle = ({ gains }: ManaMark) => {
    const at = gain ? gains.indexOf(gain) : -1
    const next = gains[(at + 1) % gains.length]
    select({ ...near(next.t), gain: next })
  }
  const tell = (g: ManaGain) =>
    [clock(g.t), named(g), manaTerms.gained[+en] + ' ' + fmt(g.amount), manaTerms.waste[+en] + ' ' + fmt(g.waste)].join(' · ')

  return (
    <section className="mana-chart" aria-label={en ? 'Mana over time' : '蓝量曲线'}>
      <header>
        <h4>{en ? 'Mana over time' : '蓝量曲线'}</h4>
        <span>
          {fmt(points.length)} {en ? 'samples' : '个采样点'}
        </span>
        {hidden > 0 && (
          <label title={en ? 'Include gains smaller than 3% of maximum mana' : '勾选后同时标出单次不足蓝量上限 3% 的小额回蓝'}>
            <input type="checkbox" checked={all} onChange={(e) => showAll(e.target.checked)} />
            {(en ? 'Small gains' : '小额回蓝') + ' (' + fmt(hidden) + ')'}
          </label>
        )}
        {row.waste > 0 && (
          <label>
            <input type="checkbox" checked={overflow} onChange={(e) => showOverflow(e.target.checked)} />
            {en ? 'Mark overflow' : '标记溢出'}
            <i />
          </label>
        )}
      </header>
      <div className="mana-plot" ref={plot} style={{ height: foot + 44 }}>
        <svg
          width={width}
          height={foot + 44}
          role="slider"
          tabIndex={0}
          aria-label={en ? 'Mana samples. Use the arrow keys.' : '蓝量采样，按方向键逐点查看'}
          aria-valuemin={0}
          aria-valuemax={duration}
          aria-valuenow={picked.t}
          aria-valuetext={[clock(picked.t), name, sample && manaShare(sample)].filter(Boolean).join(' · ')}
          onKeyDown={(e) => {
            const at = points.indexOf(nearestMana(points, picked.t))
            const to = {
              ArrowLeft: at - 1,
              ArrowDown: at - 1,
              ArrowRight: at + 1,
              ArrowUp: at + 1,
              Home: 0,
              End: points.length - 1,
            }[e.key]
            if (to === undefined) return
            e.preventDefault()
            const s = points[Math.max(0, Math.min(points.length - 1, to))]
            select({ t: s.t, sample: s })
          }}
          onClick={(e) => {
            const left = e.currentTarget.getBoundingClientRect().left
            const s = nearestMana(points, ((e.clientX - left - axis) / (width - axis)) * duration)
            select({ t: s.t, sample: s })
          }}
        >
          <defs>
            <pattern id="mana-gap" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
              <path d="M0,0V6" />
            </pattern>
          </defs>
          {[100, 75, 50, 25, 0].map((share) => (
            <g key={share}>
              <text x={axis - 8} y={foot - share + 3.5} textAnchor="end">
                {share}%
              </text>
              <line className={share ? 'hair' : ''} x1={axis} x2={width} y1={foot - share + 0.5} y2={foot - share + 0.5} />
            </g>
          ))}
          {bands.map(({ from, to }, i) => (
            <g className="band" key={i}>
              <rect x={from} y={lane} width={to - from} height={height} />
              <path d={`M${from},${lane}V${foot}M${to},${lane}V${foot}`} />
            </g>
          ))}
          {breaks.map(({ from, to, rise }) => (
            <rect className="gap" key={from} x={x(from)} y={lane} width={x(to) - x(from)} height={height}>
              <title>
                {(en ? 'No mana samples ' : '无蓝量采样 ') + clock(from) + '–' + clock(to) +
                  (rise ? (en ? ' · Net gain ' : ' · 净增 ') + fmt(rise) : '')}
              </title>
            </rect>
          ))}
          <path className="area" d={drawn(true)} />
          <path className="line" d={drawn(false)} />
          {dots.map((s) => (
            <circle className="dot" key={s.t} cx={x(s.t)} cy={y(s)} r="2" />
          ))}
          {deaths.map(({ t }) => (
            <line className="death" key={t} x1={x(t)} x2={x(t)} y1={lane - 2} y2={foot} />
          ))}
          {overflow &&
            manaOverflows(row, spell).map((g, i) => (
              <circle className="over" key={i} cx={x(g.t)} cy={lane} r="2.5">
                <title>{tell(g)}</title>
              </circle>
            ))}
          {uses.map(({ t }, i) => (
            <line key={i} className="stem" x1={x(t)} x2={x(t)} y1={foot - 5} y2={foot + 6} />
          ))}
          <line className="cursor" x1={x(picked.t)} x2={x(picked.t)} y1={lane} y2={foot} />
          {sample && <circle className="picked" cx={x(picked.t)} cy={y(sample)} r="5" />}
          {[0, ...ticks].map((t) => (
            <text key={t} x={x(t)} y={foot + 40} textAnchor={t ? 'middle' : 'start'}>
              {clock(t)}
            </text>
          ))}
          <text x={width} y={foot + 40} textAnchor="end">
            {clock(f.duration)}
          </text>
        </svg>
        {bands.map(({ buff, span, from }, i) => {
          if (i && bands[i - 1].from === from) return null
          const same = bands.filter((b) => b.from === from)
          const space = room(from)
          const seconds = (span.cut ? '≈' : '') + Math.round(span.last - span.first) + (en ? ' s' : ' 秒')
          return space < 13 ? null : (
            <span
              className="mana-band"
              key={i}
              style={{ left: from, maxWidth: space }}
              title={same.map((b) => manaName(b.buff, actor) + ' · ' + clock(b.span.first) + '–' + clock(b.span.last)).join('\n')}
            >
              <ManaIcon id={buff.id} name={buff.name} />
              {same.length > 1 && <small>+{same.length - 1}</small>}
              <b>{manaName(buff, actor)}</b>
              <small>{seconds}</small>
            </span>
          )
        })}
        {deaths.map(({ t }) => (
          <Skull key={t} style={{ left: x(t) - 6 }} role="img" aria-label={clock(t) + (en ? ' died' : ' 阵亡')} />
        ))}
        {marks.map((mark) => {
          const { gains } = mark
          const lead = gains.reduce((most, g) => (g.amount > most.amount ? g : most))
          const said = gains.map(tell)
          return (
            <button
              className="mana-use"
              key={gains[0].t + ' ' + lead.spellId}
              style={{ left: mark.x - 12, top: foot + 3 }}
              aria-pressed={!!gain && gains.includes(gain)}
              aria-label={said.join(en ? '; ' : '；')}
              title={said.join('\n')}
              onClick={() => cycle(mark)}
            >
              <ManaIcon id={lead.spellId} name={lead.spell} />
              {gains.length > 1 && <small>+{gains.length - 1}</small>}
            </button>
          )
        })}
      </div>
      <div className="mana-readout">
        <output>
          <b>{clock(picked.t)}</b>
          <span title={name}>{name}</span>
          <span>
            {gain ? (
              <>
                <strong>+{fmt(gain.amount)}</strong>
                {' ' + manaTerms.waste[+en] + ' ' + fmt(gain.waste)}
                {sample && (en ? ' · Mana ' : ' · 蓝量 ') + manaShare(sample)}
              </>
            ) : (
              sample && fmt(sample.power) + ' / ' + fmt(sample.cap) + ' (' + manaShare(sample) + ')'
            )}
          </span>
        </output>
        <button
          title={en ? 'Replay from two seconds earlier' : '从此前两秒开始回放'}
          onClick={() => seek(Math.max(0, picked.t - 2), actor.id, true)}
        >
          <Play />
          <span>{en ? 'Replay −2 s' : '提前 2 秒回放'}</span>
        </button>
      </div>
    </section>
  )
}
