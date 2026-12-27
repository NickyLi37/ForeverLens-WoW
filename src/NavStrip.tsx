import { useLayoutEffect, useRef, type KeyboardEvent } from 'react'

// Scroll just the strip. scrollIntoView would reset the document or move a replay
// below the fold when the selected tool comes from a shortcut or a deep link.
export function useNavStrip<T extends HTMLElement>(active: string, vertical = false) {
  const ref = useRef<T>(null)
  useLayoutEffect(() => {
    const strip = ref.current
    if (!strip) return
    const reveal = () => {
      const x = strip.scrollWidth > strip.clientWidth
      const y = vertical && strip.scrollHeight > strip.clientHeight
      if (!x && !y) return
      const item = strip.querySelector(
        '[aria-current="page"], [aria-current="true"], [aria-pressed="true"], [aria-selected="true"]',
      )
      if (!item) return
      const frame = strip.getBoundingClientRect()
      const rect = item.getBoundingClientRect()
      if (x) {
        if (rect.left < frame.left) strip.scrollLeft += rect.left - frame.left - 8
        else if (rect.right > frame.right) strip.scrollLeft += rect.right - frame.right + 8
      }
      if (y) {
        const top = frame.top + (parseFloat(getComputedStyle(strip).scrollPaddingTop) || 0)
        if (rect.top < top) strip.scrollTop += rect.top - top - 4
        else if (rect.bottom > frame.bottom) strip.scrollTop += rect.bottom - frame.bottom + 4
      }
    }
    reveal()
    const observer = new ResizeObserver(reveal)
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
