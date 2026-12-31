import { useLayoutEffect, useRef, useState } from 'react'
import { clock } from './analysis.ts'
import { timeScale } from './scale.ts'

/** The time below a chart that shows a fight from its start to its end. */
export function TimeScale({ duration }: { duration: number }) {
  const line = useRef<HTMLDivElement>(null)
  const [width, measure] = useState(330)
  useLayoutEffect(() => {
    // What is hidden has no width. Keep the last one.
    const observer = new ResizeObserver(([entry]) => measure((w) => entry.contentRect.width || w))
    observer.observe(line.current!)
    return () => observer.disconnect()
  }, [])
  return (
    <div className="fl-scale" ref={line} aria-hidden="true">
      {timeScale(duration, width / 66).map((t, i) => (
        <time key={i} style={{ left: (100 * t) / Math.max(0.001, duration) + '%' }}>
          {clock(t)}
        </time>
      ))}
    </div>
  )
}
