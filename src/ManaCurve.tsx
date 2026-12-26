import { useLayoutEffect, useMemo, useRef, useState } from 'react'
import { Play } from 'lucide-react'
import { clock, fmt } from './analysis.ts'
import { language } from './locale.ts'
import { manaName, type ManaMember } from './mana.ts'
import { manaMarkers, manaSeries, nearestMana, type ManaMarker, type ManaPoint } from './manaCurve.ts'
import type { Fight } from './model.ts'
import type { Seek } from './watch.ts'

const percent = (s: ManaPoint) => (100 * s.power / s.cap).toFixed(1) + '%'

export function ManaCurve({ f, row, spell, seek }: { f: Fight; row: ManaMember; spell: number; seek: Seek }) {
  const en = language()
  const series = useMemo(() => manaSeries(f, row.actor), [f, row.actor])
  const { points, low } = series
  const [overflow, showOverflow] = useState(false)
  const markers = useMemo(() => manaMarkers(series, row, spell, overflow), [series, row, spell, overflow])
  const [choice, select] = useState<ManaMarker>()
  const picked = choice && (!choice.gain || markers.includes(choice)) ? choice : markers.find(m => m.low)
  const plot = useRef<SVGSVGElement>(null)
  const [width, resize] = useState(600)
  useLayoutEffect(() => {
    const svg = plot.current
    if (!svg) return
    const observer = new ResizeObserver(([entry]) => {
      if (entry.contentRect.width > 0) resize(Math.round(entry.contentRect.width))
    })
    observer.observe(svg)
    return () => observer.disconnect()
  }, [!!low])
  const duration = Math.max(.001, f.duration)
  const left = 42, right = width - 24, top = 13, bottom = 158
  const x = (t: number) => left + t / duration * (right - left)
  const y = (s: ManaPoint) => bottom - (bottom - top) * s.power / s.cap
  const path = useMemo(() => points.map((s, i) =>
    (s.start ? 'M' : 'L') + x(s.t).toFixed(2) + ',' + y(s).toFixed(2) +
    (s.start && (!points[i + 1] || points[i + 1].start) ? 'h0.1' : '')
  ).join(''), [points, duration, width])
  if (!low || !picked) return null
  const name = (m: ManaMarker) => m.gain
    ? manaName({ id: m.gain.spellId, name: m.gain.spell }, row.actor)
    : m.low ? en ? 'Lowest %' : '最低蓝量' : en ? 'Sample' : '采样'
  const label = (m: ManaMarker) => name(m)
  const step = [1, 2, 5, 10, 15, 30, 60, 120, 300, 600, 900, 1800, 3600]
    .find(s => s * (right - left) / duration >= 60) ?? Math.ceil(duration / 4)
  const ticks = Array.from({ length: Math.floor(duration / step) + 1 }, (_, i) => i * step)
  const sample = picked.sample
  const index = sample ? points.indexOf(sample) : -1
  const before = sample && !sample.start ? points[index - 1] : undefined
  const pick = (s: ManaPoint) => select(markers.find(m => m.sample === s) ?? { sample: s, t: s.t })
  return <section className="mc" aria-label={en ? 'Mana over time' : '蓝量曲线'}>
    <div className="mc-header">
      <h4>{en ? 'Mana over time' : '蓝量曲线'}</h4>
      <span>{fmt(points.length)} {en ? 'samples' : '个采样点'}</span>
      {!spell && row.waste > 0 && <label>
        <input type="checkbox" checked={overflow} onChange={e => showOverflow(e.currentTarget.checked)} />
        {en ? 'Mark overflow' : '标记溢出'}
      </label>}
    </div>
    <svg ref={plot} viewBox={'0 0 ' + width + ' 190'} role="slider" tabIndex={0}
      aria-label={en ? 'Mana samples. Use arrow keys to inspect.' : '蓝量采样，按方向键逐点查看'}
      aria-valuenow={picked.t} aria-valuemin={0} aria-valuemax={duration}
      aria-valuetext={clock(picked.t, true) + (sample ? ' · ' + percent(sample) : '')}
      onKeyDown={e => {
        if (!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Home','End'].includes(e.key)) return
        e.preventDefault()
        const i = index >= 0 ? index : points.indexOf(nearestMana(points, picked.t))
        const dir = e.key === 'ArrowLeft' || e.key === 'ArrowDown' ? -1 : 1
        pick(points[e.key === 'Home' ? 0 : e.key === 'End' ? points.length - 1 :
          Math.max(0, Math.min(points.length - 1, i + dir))])
      }}
      onClick={e => {
        const rect = e.currentTarget.getBoundingClientRect()
        const t = ((e.clientX - rect.left) * width / rect.width - left) / (right - left) * duration
        pick(nearestMana(points, t))
      }}>
      {[0,25,50,75,100].map(v => {
        const at = bottom - v / 100 * (bottom - top)
        return <g key={v}><text x={left-7} y={at+4} textAnchor="end">{v}%</text>
          <line x1={left} x2={right} y1={at} y2={at} /></g>
      })}
      {ticks.map(t => <text key={t} x={x(t)} y="181" textAnchor="middle">{clock(t)}</text>)}
      <path className="mc-curve" d={path} />
      <line className="mc-cursor" x1={x(picked.t)} x2={x(picked.t)} y1={top} y2={bottom}/>
      {markers.map((m,i) => <circle key={i} className={m.sample ? '' : 'mc-unmatched'}
        cx={x(m.t)} cy={m.sample ? y(m.sample) : bottom + 4} r={4}
        onClick={e => { e.stopPropagation(); select(m) }}>
        <title>{clock(m.t,true)} · {name(m)}</title>
      </circle>)}
      <circle className="mc-selected" cx={x(picked.t)} cy={sample ? y(sample) : bottom + 4} r="6" />
    </svg>
    <div className="mc-markers">
      {markers.map((m,i) => <button key={i} title={name(m) + ' · ' + clock(m.t,true)}
        aria-pressed={m === picked || (!!picked.low && !!m.low)} onClick={() => select(m)}>
        <small>{clock(m.t)}</small><span>{label(m)}</span>
      </button>)}
    </div>
    <div className="mc-readout">
      <output>
        <b>{clock(picked.t,true)}　{name(picked)}</b>
        {sample && <span>{fmt(sample.power)} / {fmt(sample.cap)} ({percent(sample)})</span>}
        {picked.gain && <span>{en ? 'Gained ' : '有效回蓝 '}{fmt(picked.gain.amount)}
          {' · '}{en ? 'Overflow ' : '溢出 '}{fmt(picked.gain.waste)}</span>}
        {picked.gain && before && <span>{en ? 'Previous sample ' : '上次采样 '}{clock(before.t,true)} · {fmt(before.power)}</span>}
        {!sample && <span>{en ? 'No simultaneous sample' : '该时刻无蓝量快照'}</span>}
      </output>
      <button className="rs-time" onClick={() => seek(Math.max(0, picked.t - 2), row.actor.id, true)}>
        <Play />{en ? 'Replay from −2s' : '提前 2 秒回放'}
      </button>
    </div>
    <p>{en ? 'Select a point to inspect it. Gaps over 4s break the line. Markers below the axis have no matching sample.'
      : '点曲线查看采样。间隔超过 4 秒处断开，横轴下方的标记表示该时刻无蓝量快照。'}
      {!!row.observed?.acrossGaps && (en
        ? ' Total rises include ' + fmt(row.observed.acrossGaps) + ' across these gaps.'
        : '累计回升中有 ' + fmt(row.observed.acrossGaps) + ' 点来自断点两端的净增。')}</p>
  </section>
}
