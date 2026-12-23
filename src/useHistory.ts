import { useEffect, useReducer, useRef } from 'react'

type Entry = { place: string; dialog: boolean }
let settle = () => {}
/** Every dialog reports that it has opened or closed. */
export const dialogChanged = () => settle()

/**
 * The browser's Back and Forward walk through the pages of the app. `here` names the page that is
 * shown, `visit` shows the one with that name. An open dialog has an entry of its own on top of
 * its page, so that Back closes it on the first page too.
 */
export function useHistory(here: string, visit: (place: string) => void) {
  const now = useRef(here)
  now.current = here
  const go = useRef(visit)
  go.current = visit
  const shown = useRef('')
  const offsets = useRef(new Map<string, number>())
  const y = useRef(0)
  const [arrival, arrive] = useReducer((n: number) => n + 1, 0)
  const arrived = useRef(false)
  const returning = useRef(false)
  useEffect(() => {
    history.scrollRestoration = 'manual'
    const scrolled = () => {
      y.current = window.scrollY
    }
    // Brings the entry in line with the page. A step back that is under way does it at its end.
    settle = () => {
      if (returning.current) return
      const place = now.current
      const dialog = !!document.querySelector('dialog[open]')
      const at: Entry | null = history.state
      const first = !shown.current
      if (place !== shown.current) {
        // Scrolling to the top of the new page is reported only after this.
        offsets.current.set(shown.current, y.current)
        shown.current = place
      }
      if (first || at?.place !== place) {
        // A log may have been closed since. The page shown instead takes the place of the old
        // one, and a page opened from a dialog the place of the dialog.
        const replaces = first || arrived.current || at?.dialog
        history[replaces ? 'replaceState' : 'pushState']({ place, dialog: false }, '')
      }
      arrived.current = false
      if (dialog === history.state.dialog) return
      if (dialog) history.pushState({ place, dialog }, '')
      else {
        returning.current = true
        history.back()
      }
    }
    const pop = ({ state }: { state: Entry | null }) => {
      if (returning.current) {
        returning.current = false
        settle()
        return
      }
      if (!state?.place) return
      const { place } = state
      const dialog = Array.from(document.querySelectorAll('dialog[open]')).at(-1)
      dialog?.dispatchEvent(new Event('cancel', { cancelable: true }))
      if (place === now.current) {
        // Forward leads to the entry of a dialog that is closed.
        if (!dialog) settle()
        return
      }
      arrived.current = true
      arrive()
      go.current(place)
      const top = offsets.current.get(place)
      if (top) requestAnimationFrame(() => window.scrollTo(0, top))
    }
    window.addEventListener('scroll', scrolled, { passive: true })
    window.addEventListener('popstate', pop)
    return () => {
      window.removeEventListener('scroll', scrolled)
      window.removeEventListener('popstate', pop)
      settle = () => {}
    }
  }, [])
  useEffect(() => settle(), [here, arrival])
}
