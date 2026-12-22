import entries from './locales/spells.json' with { type: 'json' }
const labels: Record<number, string[]> = entries
export const spellLabels = (id?: number) => (id && labels[id]) || []
// The event may be from a different build. Leave conflicting and user-provided
// labels alone, even if a number in the record looks familiar.
export function spellTranslation(name: string, id: number | undefined, index: 0 | 1 | 2) {
  const names = spellLabels(id)
  return names.includes(name) ? names[index] : ''
}
