import { useLayoutEffect, useRef } from 'react'
import { clock, nameColor, type Roster } from './analysis.ts'
import { classIcon } from './art.ts'
import { crowdLabel } from './crowds.ts'
import type { LogEvent } from './model.ts'

/** The names behind a marker that stands for several deaths. */
export function DeathList({
  list,
  mark,
  r,
  pick,
  close,
}: {
  list: LogEvent[]
  mark: HTMLElement
  r: Roster
  pick: (e: LogEvent) => void
  close: () => void
}) {
  const box = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const el = box.current!
    el.showPopover()
    const at = mark.getBoundingClientRect()
    const left = at.left + at.width / 2 - el.offsetWidth / 2
    const below = at.bottom + 6
    el.style.left = Math.max(8, Math.min(left, innerWidth - el.offsetWidth - 8)) + 'px'
    el.style.top =
      (below + el.offsetHeight > innerHeight - 8
        ? Math.max(8, at.top - 6 - el.offsetHeight)
        : below) + 'px'
    el.querySelector('button')?.focus({ preventScroll: true })
    window.addEventListener('scroll', close, { once: true })
    return () => window.removeEventListener('scroll', close)
  }, [])
  return (
    <div
      className="death-list"
      popover="auto"
      role="group"
      aria-label={crowdLabel(list)}
      ref={box}
      onToggle={(e) => {
        if (e.newState === 'closed') close()
      }}
    >
      {list.map((e, i) => {
        const a = r.actors.get(e.dst)
        const icon = classIcon(a?.spec)
        return (
          <button
            key={i}
            onClick={() => {
              // Closing first hands the focus back to the marker.
              box.current?.hidePopover()
              pick(e)
            }}
          >
            <time>{clock(e.t, true)}</time>
            {icon && <img src={icon} alt="" />}
            <b style={{ color: a && nameColor(a) }} data-raw>
              {r.name(e.dst)}
            </b>
          </button>
        )
      })}
    </div>
  )
}
