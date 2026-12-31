import { useEffect, useReducer, useRef } from 'react'

/** A page and what is open on it. The depth counts the ways back to where the page begins. */
type Place = { page: string; open: string; depth: number }
/** `under` is what was open before, where that is one step back on the same page. */
type Entry = Place & { dialog: boolean; under?: string }
let settle = () => {}
/** Every dialog reports that it has opened or closed. */
export const dialogChanged = () => settle()

/**
 * The browser's Back and Forward walk through the pages of the app. `here` names the page that is
 * shown, `visit` shows the one with that name. Whatever opens deeper in a page has an entry of its
 * own on top, and closed by hand it leaves no step behind. An open dialog has one as well, so that
 * Back closes it on the first page too.
 */
export function useHistory(here: Place, visit: (page: string, open: string) => void) {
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
      const { page, open, depth } = now.current
      const dialog = !!document.querySelector('dialog[open]')
      const at: Entry | null = history.state
      const first = !shown.current
      if (page + open !== shown.current) {
        // Scrolling to the top of the new page is reported only after this.
        offsets.current.set(shown.current, y.current)
        shown.current = page + open
      }
      const back = () => {
        returning.current = true
        history.back()
      }
      const same = at?.page === page
      if (first || !same || at.open !== open) {
        // A log may have been closed since. The page shown instead takes the place of the old
        // one, and a page opened from a dialog the place of the dialog.
        let replaces = first || arrived.current || at?.dialog
        if (same && !replaces) {
          if (at.under === open) return back()
          replaces = depth <= at.depth
        }
        const under = !same ? undefined : replaces ? at.under : at.open
        const entry: Entry = { page, open, depth, dialog: false, under }
        history[replaces ? 'replaceState' : 'pushState'](entry, '')
      }
      arrived.current = false
      if (dialog === history.state.dialog) return
      if (dialog) history.pushState({ page, open, depth, dialog, under: open }, '')
      else back()
    }
    const pop = ({ state }: { state: Entry | null }) => {
      if (returning.current) {
        returning.current = false
        settle()
        return
      }
      if (!state?.page) return
      const { page, open } = state
      const dialog = Array.from(document.querySelectorAll('dialog[open]')).at(-1)
      dialog?.dispatchEvent(new Event('cancel', { cancelable: true }))
      if (page === now.current.page && open === now.current.open) {
        // Forward leads to the entry of a dialog that is closed.
        if (!dialog) settle()
        return
      }
      arrived.current = true
      arrive()
      // First the old place on the page. Then `visit` can bring into view what the way back is about.
      const top = offsets.current.get(page + open)
      if (top) requestAnimationFrame(() => window.scrollTo(0, top))
      go.current(page, open)
    }
    window.addEventListener('scroll', scrolled, { passive: true })
    window.addEventListener('popstate', pop)
    return () => {
      window.removeEventListener('scroll', scrolled)
      window.removeEventListener('popstate', pop)
      settle = () => {}
    }
  }, [])
  useEffect(() => settle(), [here.page, here.open, arrival])
}
