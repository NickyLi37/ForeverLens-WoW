import { useState } from 'react'
import type { Roster } from './analysis.ts'
import { namesSomebody } from './playerNames.ts'

/** Whether a file or a copied text carries character names. Off whenever its page opens, and
 * again as soon as names are hidden. */
export function useKeepNames(hidden: boolean) {
  const [keep, set] = useState(false)
  if (hidden && keep) set(false)
  return { keep: keep && !hidden, set, hidden }
}

/** Empties a search for somebody whose name has just gone from the page. The page itself stays
 * as it is. */
export function useForgetName(r: Roster, text: string, clear: () => void) {
  const [before, see] = useState(r)
  if (before === r) return
  see(r)
  if (before.hidden !== r.hidden && namesSomebody(before, text)) clear()
}

/** Stands before every button that writes members to a file or the clipboard. */
export function KeepNames({
  keep,
  set,
  hidden,
  en,
}: ReturnType<typeof useKeepNames> & { en: boolean }) {
  if (hidden) return null
  return (
    <span className="keep-names">
      {keep && (
        <small role="note">
          {en ? 'Includes real names. Ask your group before sharing.' : '含真实角色名，分享前请先取得许可'}
        </small>
      )}
      <label>
        <input type="checkbox" checked={keep} onChange={(e) => set(e.target.checked)} />
        {en ? 'Keep names' : '保留姓名'}
      </label>
    </span>
  )
}
