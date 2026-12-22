import { useMemo, useState } from 'react'
import { ArrowRight, HeartPulse } from 'lucide-react'
import { clock, fmt } from './analysis.ts'
import { language } from './locale.ts'
import { bossReading, bossTrace, tracePath, type PullSnapshot } from './attempts.ts'

const width = 500
const height = 186
const percent = (n: number) => (100 * n).toFixed(1) + '%'
export type SeekAttempt = (id: string, time: number, boss: string) => void

function series(s: PullSnapshot, end: number, label: 'A' | 'B') {
  const trace = bossTrace(s.f, s.to)
  if (!trace) return
  return {
    s,
    label,
    trace,
    path: tracePath(trace, end, width, height),
    // A marker represents a real effective heal, never an inferred hp change.
    heals: s.bossHeals.filter((e) => e.dst === trace.id),
  }
}

type Series = NonNullable<ReturnType<typeof series>>
function Reading({
  data,
  time,
  scan,
  seek,
}: {
  data: Series
  time: number
  scan: (t: number) => void
  seek: SeekAttempt
}) {
  const en = language()
  const { trace, label, s, heals } = data
  const point = bossReading(trace, time)
  const { low } = trace
  const ended = time > trace.to
  return (
    <div className={'at-reading trace-' + label} data-pull={label}>
      <div>
        <strong>{label}</strong>
        {point ? (
          <>
            <b>{percent(point.hp / point.max)}</b>
            <span>{fmt(point.hp)}</span>
          </>
        ) : (
          <span>{ended ? (en ? 'Ended' : '已结束') : en ? 'No sample' : '暂无采样'}</span>
        )}
      </div>
      <button type="button" onClick={() => scan(low.t)}>
        {en ? 'Lowest' : '最低'} {percent(low.hp / low.max)} <time>{clock(low.t)}</time>
      </button>
      {heals.length > 0 ? (
        <button type="button" onClick={() => scan(heals[0].t)}>
          {en ? 'First heal' : '首次回血'} <time>{clock(heals[0].t, true)}</time>
        </button>
      ) : (
        <small>{en ? 'No heals recorded' : '未记录到回血'}</small>
      )}
      <button
        type="button"
        className="at-rewind"
        disabled={ended}
        onClick={() => seek(s.f.id, Math.max(0, time - 3), trace.id)}
      >
        {en ? 'Replay ' : '回放 '}
        {label}
        <ArrowRight />
      </button>
    </div>
  )
}

export function BossHealth({
  first,
  second,
  seek,
}: {
  first: PullSnapshot
  second: PullSnapshot
  seek: SeekAttempt
}) {
  const en = language()
  const end = Math.max(first.to, second.to)
  const a = useMemo(() => series(first, end, 'A'), [first, end])
  const b = useMemo(() => series(second, end, 'B'), [second, end])
  const [selected, scan] = useState<number>()
  const time = Math.min(end, selected ?? end)
  if (!a || !b)
    return (
      <p className="at-quiet">
        {en
          ? 'Both pulls need samples from a single boss. Use totals to compare multiple bosses or incomplete logs.'
          : '两场战斗都需要连续的单首领血量记录。如果有多个首领或采样不足，请切换至总量对比。'}
      </p>
    )
  const label = en ? 'Boss health at elapsed time' : '按战斗时间查看首领血量'
  const x = (t: number) => (t / end) * width
  const marks = [0, 0.25, 0.5, 0.75, 1]
  return (
    <div className="at-hp">
      <div className="at-hp-key">
        <span className="trace-A">A · {en ? 'Current' : '当前'}</span>
        <span className="trace-B">B · {en ? 'Reference' : '参照'}</span>
        <span>
          <HeartPulse />
          {en ? 'Healing' : '回血'}
        </span>
        <time>{clock(time, true)}</time>
      </div>
      <div className="at-hp-plot">
        <div>
          {[100, 75, 50, 25, 0].map((v) => (
            <span key={v}>{v}%</span>
          ))}
        </div>
        <svg
          viewBox={'0 0 ' + width + ' ' + height}
          role="img"
          aria-label={label}
          preserveAspectRatio="none"
          onPointerDown={(e) => {
            const { left, width } = e.currentTarget.getBoundingClientRect()
            const t = Math.max(0, Math.min(1, (e.clientX - left) / width)) * end
            scan(Math.min(end, Math.round(t * 1000) / 1000))
          }}
        >
          {marks.map((v) => (
            <line key={v} x1={0} x2={width} y1={height * v} y2={height * v} stroke="var(--line)" />
          ))}
          {[a, b].map((d) => {
            const p = bossReading(d.trace, time)
            return (
              <g key={d.label} className={'trace-' + d.label}>
                <path
                  d={d.path}
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinejoin="round"
                  vectorEffect="non-scaling-stroke"
                />
                {d.heals.map((e, i) => {
                  const s = bossReading(d.trace, e.t)
                  return (
                    s && (
                      <circle
                        key={i}
                        data-heal-time={e.t}
                        onPointerDown={(event) => {
                          event.stopPropagation()
                          scan(e.t)
                        }}
                        cx={x(e.t)}
                        cy={(1 - s.hp / s.max) * height}
                        r="3.6"
                        fill="var(--red)"
                        stroke="var(--panel)"
                      >
                        <title>
                          {d.label} · {clock(e.t, true)} +{fmt(e.amount || 0)}
                        </title>
                      </circle>
                    )
                  )
                })}
                {p && (
                  <circle
                    cx={x(time)}
                    cy={(1 - p.hp / p.max) * height}
                    r="4.5"
                    pointerEvents="none"
                    fill="currentColor"
                    stroke="var(--panel)"
                  />
                )}
              </g>
            )
          })}
          <line
            x1={x(time)}
            x2={x(time)}
            y1="0"
            y2={height}
            stroke="var(--muted)"
            strokeDasharray="3,4"
            pointerEvents="none"
          />
        </svg>
      </div>
      <div className="at-hp-ticks">
        {marks.map((v) => (
          <span key={v}>{clock(v * end, end < 5)}</span>
        ))}
      </div>
      <input
        type="range"
        min="0"
        max={end}
        step="0.001"
        aria-label={label}
        aria-valuetext={clock(time, true)}
        value={time}
        onChange={(e) => scan(Number(e.target.value))}
        onKeyDown={(e) => {
          if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return
          e.preventDefault()
          scan(Math.max(0, Math.min(end, time + (e.key === 'ArrowRight' ? 1 : -1))))
        }}
      />
      <div className="at-hp-pair">
        {[a, b].map((d) => (
          <Reading key={d.label} data={d} time={time} scan={scan} seek={seek} />
        ))}
      </div>
      <small>
        {en
          ? 'Select a low point or first heal. Replay starts 3 seconds earlier. Gaps over 5 seconds are left blank.'
          : '点最低血量或首次回血可定位。回放从所选时间前 3 秒开始。超过 5 秒的采样间隔留空。'}
      </small>
    </div>
  )
}
