import {
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type ButtonHTMLAttributes,
  type ReactNode,
} from 'react'
import { createPortal } from 'react-dom'
import { Package } from 'lucide-react'
import { lootDetails } from './lootDetails.ts'
import type { LootItem } from './loot.ts'

type Preview = {
  button: HTMLButtonElement
  item: LootItem
  mode: 'hover' | 'focus' | 'pinned'
}

// Outside the journal's clipped columns. Keep the row in view, even when a
// narrow window leaves room for the item description on just one side.
function place(box: HTMLElement, row: DOMRect) {
  const inset = 10
  const viewport = window.visualViewport
  const left = (viewport?.offsetLeft || 0) + inset
  const top = (viewport?.offsetTop || 0) + inset
  const right = left + (viewport?.width || document.documentElement.clientWidth) - inset * 2
  const bottom = top + (viewport?.height || window.innerHeight) - inset * 2
  const before = row.left - left - inset
  const after = right - row.right - inset
  const side = Math.max(before, after)
  const beside = side >= 304
  const width = Math.min(354, beside ? side : right - left)
  const above = row.top - top - inset
  const below = bottom - row.bottom - inset
  box.style.width = width + 'px'
  box.style.maxHeight = (beside ? bottom - top : Math.max(above, below)) + 'px'
  const height = box.offsetHeight
  const wantedX = beside
    ? before >= after
      ? row.left - width - inset
      : row.right + inset
    : row.left + (row.width - width) / 2
  const wantedY = beside
    ? row.top
    : below >= height || below >= above
      ? row.bottom + inset
      : row.top - height - inset
  const x = Math.max(left, Math.min(wantedX, right - width))
  const y = Math.max(top, Math.min(wantedY, bottom - height))
  box.style.left = x + 'px'
  box.style.top = y + 'px'
  // Continue the hover target across the 10px gap, even at a slow pointer speed.
  const bridge = box.querySelector<HTMLElement>('.loot-tip-bridge')!
  bridge.style.left = (beside ? Math.min(row.right, x + width) : x) + 'px'
  bridge.style.top = (beside ? y : Math.min(row.bottom, y + height)) + 'px'
  bridge.style.width = (beside ? inset : width) + 'px'
  bridge.style.height = (beside ? height : inset) + 'px'
}

// A single preview serves the matched list and the other drops. The delay on
// leave lets the pointer cross the gutter and scroll or select the description.
export function useLootTooltip(meta: (item: LootItem) => ReactNode) {
  const id = useId()
  const tip = useRef<HTMLDivElement>(null)
  const timer = useRef<number>(undefined)
  const pending = useRef<HTMLButtonElement>(undefined)
  const dismissed = useRef<HTMLButtonElement>(undefined)
  const [open, setOpen] = useState<Preview>()
  function cancel() {
    window.clearTimeout(timer.current)
    pending.current = undefined
  }
  function close() {
    cancel()
    setOpen(undefined)
  }
  function leave() {
    cancel()
    if (open?.mode === 'hover') timer.current = window.setTimeout(close, 180)
  }
  useLayoutEffect(() => {
    const box = tip.current
    const row = open?.button.getBoundingClientRect()
    if (box && row) place(box, row)
    function outside(event: Event) {
      const target = event.target as Node
      if (!box?.contains(target) && !open?.button.contains(target)) close()
    }
    function scroll(event: Event) {
      if (box?.contains(event.target as Node)) return
      // Tab can scroll a newly focused row into view before the scroll event.
      if (open && row && open.button.getBoundingClientRect().top === row.top) return
      close()
    }
    function key(event: KeyboardEvent) {
      if (event.isComposing) return
      if (event.key === 'Escape' && (pending.current || open)) {
        event.preventDefault()
        event.stopPropagation()
        const button = open?.button || pending.current
        dismissed.current = button?.matches(':hover') ? button : undefined
        if (box?.contains(document.activeElement)) button?.focus({ preventScroll: true })
        close()
        return
      }
      if (
        !open ||
        !box ||
        document.activeElement !== open.button ||
        event.ctrlKey ||
        event.metaKey ||
        event.altKey
      )
        return
      if (box.scrollHeight <= box.clientHeight) return
      const page = Math.max(40, box.clientHeight - 40)
      const step: Record<string, number> = {
        ArrowDown: 36,
        ArrowUp: -36,
        PageDown: page,
        PageUp: -page,
        Home: -box.scrollHeight,
        End: box.scrollHeight,
      }
      if (Object.hasOwn(step, event.key)) {
        event.preventDefault()
        box.scrollTop += step[event.key]
      }
    }
    const controller = new AbortController()
    const { signal } = controller
    document.addEventListener('keydown', key, { signal, capture: true })
    document.addEventListener('pointerdown', outside, { signal, capture: true })
    document.addEventListener('focusin', outside, { signal, capture: true })
    // Search can still be focused while a hovered result changes in place.
    document.addEventListener('input', outside, { signal, capture: true })
    document.addEventListener('scroll', scroll, { signal, capture: true })
    window.addEventListener('resize', close, { signal })
    window.addEventListener('blur', close, { signal })
    window.visualViewport?.addEventListener('resize', close, { signal })
    window.visualViewport?.addEventListener('scroll', close, { signal })
    return () => {
      cancel()
      controller.abort()
    }
  }, [open])

  function trigger(item: LootItem): ButtonHTMLAttributes<HTMLButtonElement> {
    const active = open?.item === item
    return {
      'aria-describedby': active ? id : undefined,
      'aria-expanded': active,
      onFocus: ({ currentTarget: button }) => {
        if (!active) setOpen({ button, item, mode: 'focus' })
      },
      // A stationary cursor should not open a preview as rows scroll past it.
      onPointerMove: ({ currentTarget: button, pointerType, buttons }) => {
        if (
          pointerType === 'touch' ||
          buttons ||
          open?.mode === 'pinned' ||
          dismissed.current === button ||
          pending.current === button
        )
          return
        cancel()
        if (active) return
        pending.current = button
        timer.current = window.setTimeout(() => {
          if (button.isConnected && button.matches(':hover'))
            setOpen({ button, item, mode: 'hover' })
        }, 120)
      },
      onPointerLeave: () => {
        dismissed.current = undefined
        leave()
      },
      onClick: ({ currentTarget: button }) => {
        cancel()
        if (active && open.mode === 'pinned') {
          dismissed.current = button.matches(':hover') ? button : undefined
          close()
        } else {
          setOpen({ button, item, mode: 'pinned' })
        }
      },
    }
  }
  const item = open?.item
  const tooltip =
    item &&
    createPortal(
      <div
        className="loot-tooltip"
        key={item.id}
        ref={tip}
        id={id}
        role="tooltip"
        tabIndex={-1}
        onPointerEnter={cancel}
        onPointerLeave={leave}
      >
        <span className="loot-tip-bridge" aria-hidden />
        <div className="loot-tip-head" aria-hidden>
          <i className={'lo-icon q' + item.quality}>
            {item.icon ? <img src={item.icon} alt="" /> : <Package />}
          </i>
          <div>
            <b data-raw="1" className={'lo-q' + item.quality}>
              {item.name}
            </b>
            <small>#{item.id}</small>
          </div>
        </div>
        {meta(item)}
        <div className="loot-tip-lines">
          {lootDetails(item).map(({ text, right, tone, gap }, index) => (
            <div key={index} data-tone={tone} className={gap ? 'loot-tip-gap' : undefined}>
              <span data-raw="1">{text}</span>
              {right && <span data-raw="1">{right}</span>}
            </div>
          ))}
        </div>
      </div>,
      document.body,
    )
  return { trigger, tooltip }
}
