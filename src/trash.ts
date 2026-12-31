// Dangerous trash of the raids: what it does and how to answer it. Keyed by instance, like its loot.
import pages from './guides/trash.json' with { type: 'json' }

type Pair = [string, string]
/** The picture of an entry that holds these notes and nothing else. */
export const trashIcon = 'inv_misc_bone_humanskull_01'
export type TrashNote = {
  npc: number
  /** Further numbers of the same creature in this instance. */
  also?: number[]
  name: Pair
  /** The first one gives the note its icon. A death to any of them is answered with `how`. */
  ids: number[]
  what: Pair
  how: Pair
  /** Keys of guides/sources.json. */
  sources: string[]
}
export type TrashPage = {
  /** The day every note of this instance was checked. */
  checked: string
  /** `log`: the numbers and the advice match recorded pulls. */
  evidence?: 'log' | 'sources'
  rows: TrashNote[]
}
export const trashPages = pages as unknown as Record<string, TrashPage>
/** Every number of the creature. */
export const creatures = ({ npc, also = [] }: TrashNote) => [npc, ...also]
/**
 * The note that answers a spell in this instance, or a plain hit of the creature `npc`, which has no
 * spell of its own. Elsewhere other creatures use the same Cleave.
 */
export function trashNote(map: number | undefined, spell?: number, npc?: number) {
  return trashPages[String(map)]?.rows.find(
    (row) => row.ids.includes(spell || 0) || creatures(row).includes(npc || 0),
  )
}
/** Every word of the notes of an instance, for the search. */
export const trashTerms = (key: string) =>
  (trashPages[key]?.rows || []).flatMap((row) => [...row.name, ...row.what, ...row.how]).join(' ')
