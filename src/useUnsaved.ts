import { useEffect, useMemo, useReducer, useRef } from 'react'
import type { Fight } from './model.ts'
import { ruled } from './reviewMetrics.ts'
import type { Book } from './storage.ts'
import { unsaved } from './vault.ts'

const nothing = { logs: 0, rulings: false }
// Reading a log again replaces its list of fights, so a watched log is not in here for long.
const imported = new WeakSet<Fight[]>()
export const pending = (books: Book[]) => unsaved(books, imported)
/** Asks before closing would lose logs that were imported by hand, or rulings. */
export function useUnsaved(books: Book[], example: boolean, save: () => Promise<boolean>) {
  const [version, recount] = useReducer((n: number) => n + 1, 0)
  const { logs, rulings } = useMemo(
    () => (example ? nothing : pending(books)),
    [books, example, version],
  )
  const saving = useRef(save)
  saving.current = save
  useEffect(() => {
    ruled.addEventListener('change', recount)
    return () => ruled.removeEventListener('change', recount)
  }, [])
  useEffect(
    () =>
      window.lens?.onSaveAndLeave(() =>
        saving.current().then((saved) => window.lens!.leave(saved)),
      ),
    [],
  )
  useEffect(() => {
    // The desktop app asks from its main process.
    if (window.lens) {
      void window.lens.unsaved({ logs, rulings })
      return
    }
    if (!logs && !rulings) return
    const ask = (e: BeforeUnloadEvent) => e.preventDefault()
    window.addEventListener('beforeunload', ask)
    return () => window.removeEventListener('beforeunload', ask)
  }, [logs, rulings])
  return {
    recount,
    imported: (list: Book[]) => list.forEach((b) => imported.add(b.fights)),
    exported() {
      books.forEach((b) => imported.delete(b.fights))
      recount()
    },
  }
}
