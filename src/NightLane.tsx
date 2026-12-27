import { useLayoutEffect, useMemo, useRef, useState, type MouseEvent } from 'react'
import { bossIcon } from './art.ts'
import { currentLocale } from './locale.ts'
import { useNavStrip } from './NavStrip.tsx'
import { bossLabel, hours, type Night } from './night.ts'
import { layLane } from './nightLane.ts'
import { PullMark, pullLabel } from './NightMark.tsx'

/** The evening on one line of time. Every block opens its pull. */
export function NightLane({
  night,
  en,
  marked,
  open,
}: {
  night: Night
  en: boolean
  /** The way back from a pull leads to its block. */
  marked: boolean
  open: (id: string) => void
}) {
  const frame = useRef<HTMLDivElement>(null)
  const tip = useRef<HTMLDivElement>(null)
  const strip = useNavStrip<HTMLDivElement>('')
  const [room, measure] = useState(1100)
  const [shown, point] = useState<string>()
  // Tab reaches one block, the last one at first, and then the one that had the focus.
  const [stop, rove] = useState<string>()
  useLayoutEffect(() => {
    const observer = new ResizeObserver(([entry]) =>
      measure((width) => Math.floor(entry.contentRect.width) || width),
    )
    observer.observe(frame.current!)
    return () => observer.disconnect()
  }, [])
  const locale = currentLocale()
  const lane = useMemo(() => layLane(night, room, locale), [night, room, locale])
  const { attempts, tracks } = lane
  const current = attempts.find((a) => a.pull.fight.id === shown)
  const entry = attempts.find((a) => a.pull.fight.id === stop) ?? attempts[attempts.length - 1]
  useLayoutEffect(() => {
    const box = tip.current
    if (!box || !current) return
    const middle = current.x + current.w / 2
    const left = Math.max(0, Math.min(middle - box.offsetWidth / 2, room - box.offsetWidth))
    box.style.left = left + 'px'
    box.style.setProperty('--middle', middle - left + 'px')
  }, [current, room])

  // A short pull is only a few pixels wide. The pointer need not hit it exactly.
  const nearest = (e: MouseEvent<HTMLElement>) => {
    const { left, top, height } = e.currentTarget.getBoundingClientRect()
    const x = e.clientX - left
    const track = Math.floor(((e.clientY - top) / height) * tracks)
    const away = (a: (typeof attempts)[number]) => Math.max(a.x - x, x - a.x - a.w, 0)
    const [found] = attempts
      .filter((a) => a.track === track && away(a) <= 10)
      .sort((a, b) => away(a) - away(b))
    return found?.pull.fight.id
  }
  const label = ({ row, pull, number }: (typeof attempts)[number]) =>
    bossLabel(row, locale) + ' · ' + pullLabel(pull, number, en)
  // Two groups that fought at the same time share the height of the lane.
  const thick = Math.floor((32 - 2 * (tracks - 1)) / tracks)
  return (
    <div className="nt-lane" ref={frame}>
      {lane.raids.length > 0 && (
        <div className="nt-lane-raids" aria-hidden="true">
          {lane.raids.map(({ x, w, name }) => (
            <i key={x} style={{ left: x, width: w }}>
              <span>{name}</span>
            </i>
          ))}
        </div>
      )}
      <div className="nt-lane-runs" aria-hidden="true" data-faces={lane.runs.some((r) => r.face) ? '' : undefined}>
        {lane.runs.map(({ row, x, w, face, name, rule }) => {
          const icon = face && bossIcon(row.pulls[0].fight)
          return (
            <span key={x} style={{ left: x, width: w }} data-rule={rule ? '' : undefined}>
              {icon && <img src={icon} alt="" draggable={false} />}
              {name}
            </span>
          )
        })}
      </div>
      <div
        className="nt-lane-track"
        style={{ cursor: current ? 'pointer' : undefined }}
        onPointerMove={(e) => {
          if (e.pointerType === 'mouse') point(nearest(e))
        }}
        onPointerLeave={() => point(undefined)}
        onClick={(e) => {
          const id = e.target === e.currentTarget && nearest(e)
          if (id) open(id)
        }}
      >
        {lane.unlogged.map(({ x, w, span }) => {
          const text = (en ? 'Not logged ' : '无记录 ') + hours(span)
          return (
            <i key={x} className="nt-lost" style={{ left: x, width: w }} role="img" aria-label={text} title={text} />
          )
        })}
        {lane.trash.map(({ x, w }, i) => (
          <i key={i} className="nt-packs" style={{ left: x, width: w }} aria-hidden="true" />
        ))}
        {lane.idle && lane.idle.w > 12 && (
          <i className="nt-pause" style={{ left: lane.idle.x, width: lane.idle.w }} aria-hidden="true" />
        )}
        <div
          {...strip}
          role="toolbar"
          aria-label={en ? 'Timeline' : '时间线'}
          onKeyDown={(e) => {
            if (e.key === 'Escape') point(undefined)
            else strip.onKeyDown(e)
          }}
        >
          {attempts.map(({ pull, track, x, w }, i) => (
            <button
              key={pull.fight.id}
              type="button"
              className="nt-block"
              data-pull={marked ? pull.fight.id : undefined}
              data-shown={pull === current?.pull ? '' : undefined}
              aria-label={label(attempts[i])}
              tabIndex={attempts[i] === entry ? 0 : -1}
              style={{
                left: x,
                width: w,
                ...(tracks > 1 && { top: 3 + track * (thick + 2), height: thick }),
              }}
              onFocus={() => {
                point(pull.fight.id)
                rove(pull.fight.id)
              }}
              onBlur={() => point(undefined)}
              onClick={() => open(pull.fight.id)}
            >
              <PullMark pull={pull} />
            </button>
          ))}
        </div>
      </div>
      <div className="nt-lane-times" aria-hidden="true">
        {lane.ticks.map(({ x, text }) => (
          <time key={x} style={{ left: x }}>
            {text}
          </time>
        ))}
      </div>
      {current && (
        <div className="nt-tip" ref={tip} aria-hidden="true">
          {label(current)}
        </div>
      )}
    </div>
  )
}
