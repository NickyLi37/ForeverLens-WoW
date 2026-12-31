import { Children, useLayoutEffect, useRef, type ComponentProps, type KeyboardEvent } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'

// Scroll just the strip. scrollIntoView would reset the document or move a replay
// below the fold when the selected tool comes from a shortcut or a deep link.
function reveal(strip: HTMLElement, item: Element, vertical = false) {
  const x = strip.scrollWidth > strip.clientWidth
  const y = vertical && strip.scrollHeight > strip.clientHeight
  if (!x && !y) return
  const frame = strip.getBoundingClientRect()
  const rect = item.getBoundingClientRect()
  if (x) {
    // Where the ends fade out, the item stands clear of them.
    const edge = parseFloat(getComputedStyle(strip).scrollPaddingLeft) || 0
    if (rect.left < frame.left + edge) strip.scrollLeft += rect.left - frame.left - (edge || 8)
    else if (rect.right > frame.right - edge)
      strip.scrollLeft += rect.right - frame.right + (edge || 8)
  }
  if (y) {
    const top = frame.top + (parseFloat(getComputedStyle(strip).scrollPaddingTop) || 0)
    if (rect.top < top) strip.scrollTop += rect.top - top - 4
    else if (rect.bottom > frame.bottom) strip.scrollTop += rect.bottom - frame.bottom + 4
  }
}

export function useNavStrip<T extends HTMLElement>(active: string, vertical = false) {
  const ref = useRef<T>(null)
  useLayoutEffect(() => {
    const strip = ref.current
    if (!strip) return
    const show = () => {
      const item = strip.querySelector(
        '[aria-current="page"], [aria-current="true"], [aria-pressed="true"], [aria-selected="true"]',
      )
      if (item) reveal(strip, item, vertical)
    }
    show()
    const observer = new ResizeObserver(show)
    observer.observe(strip)
    return () => observer.disconnect()
  }, [active, vertical])
  const onKeyDown = (event: KeyboardEvent<T>) => {
    if (event.altKey || event.ctrlKey || event.metaKey || event.nativeEvent.isComposing) return
    const items = Array.from(
      event.currentTarget.querySelectorAll<HTMLButtonElement>('button:not(:disabled)'),
    )
    const index = items.indexOf(event.target as HTMLButtonElement)
    if (index < 0) return
    const next =
      event.key === 'Home'
        ? 0
        : event.key === 'End'
          ? items.length - 1
          : event.key === (vertical ? 'ArrowUp' : 'ArrowLeft')
            ? (index + items.length - 1) % items.length
            : event.key === (vertical ? 'ArrowDown' : 'ArrowRight')
              ? (index + 1) % items.length
              : -1
    if (next < 0) return
    event.preventDefault()
    items[next].focus()
  }
  return { ref, onKeyDown }
}

/** A line of buttons that can be longer than its room. An end with more behind it fades out beside
 * an arrow, and the wheel moves the line. On the keyboard it follows the focus. */
export function Strip({ active, ...line }: { active: string } & ComponentProps<'div'>) {
  const strip = useNavStrip<HTMLDivElement>(active)
  const { ref } = strip
  useLayoutEffect(() => {
    const el = ref.current!, box = el.parentElement!
    const look = () => {
      const rest = el.scrollWidth - el.clientWidth - el.scrollLeft
      el.dataset.more = (el.scrollLeft >= 1 ? 'start ' : '') + (rest > 1 ? 'end' : '')
    }
    const turn = (e: WheelEvent) => {
      if (e.ctrlKey || e.metaKey || e.shiftKey || Math.abs(e.deltaX) > Math.abs(e.deltaY)) return
      const from = el.scrollLeft
      el.scrollLeft += e.deltaY * (e.deltaMode ? 16 : 1)
      // At its end the wheel moves the page again.
      if (el.scrollLeft !== from) e.preventDefault()
    }
    look()
    const observer = new ResizeObserver(look)
    for (const each of [el, ...el.children]) observer.observe(each)
    el.addEventListener('scroll', look, { passive: true })
    box.addEventListener('wheel', turn, { passive: false })
    return () => {
      observer.disconnect()
      el.removeEventListener('scroll', look)
      box.removeEventListener('wheel', turn)
    }
  }, [ref, Children.count(line.children)])
  const move = (way: number) => {
    const el = ref.current!
    const calm = matchMedia('(prefers-reduced-motion: reduce)').matches
    const rest = way < 0 ? el.scrollLeft : el.scrollWidth - el.clientWidth - el.scrollLeft
    // A step of less than the line, so that the last button seen is still there. No sliver stays.
    const step = 0.7 * el.clientWidth
    el.scrollBy({ left: way * (rest < 1.4 * step ? rest : step), behavior: calm ? 'auto' : 'smooth' })
  }
  return (
    <div className="fl-strip">
      <div
        {...line}
        {...strip}
        // A click does not move the line: the button would slip away below the pointer.
        onFocus={(e) => e.target.matches(':focus-visible') && reveal(e.currentTarget, e.target)}
      />
      <button aria-hidden tabIndex={-1} onClick={() => move(-1)}>
        <ChevronLeft />
      </button>
      <button aria-hidden tabIndex={-1} onClick={() => move(1)}>
        <ChevronRight />
      </button>
    </div>
  )
}
