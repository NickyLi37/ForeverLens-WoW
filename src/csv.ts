import { fightName } from './analysis.ts'
import { csvCell } from './finder.ts'
import { t } from './locale.ts'
import type { Fight } from './model.ts'

/** What a file holds and the fight it is from, without its ending. Without names it says no time
 * either: the time of a pull leads back to the raid. */
export function fileName(what: string, f: Fight, keep: boolean, attempt = '') {
  const time = f.started.slice(0, 16).replace(/[-:]/g, '').replace('T', '-')
  const parts = ['ForeverLens', t(what), t(fightName(f)), attempt, keep ? time : '']
  // Windows refuses these characters.
  return parts.filter(Boolean).join('-').replace(/[\\/:*?"<>|]/g, ' ')
}
export const csvName = (what: string, f: Fight, keep: boolean) => fileName(what, f, keep) + '.csv'
export function downloadCsv(name: string, table: (string | number | undefined)[][]) {
  const link = document.createElement('a')
  link.href = URL.createObjectURL(
    new Blob(['\uFEFF' + table.map((row) => row.map(csvCell).join(',')).join('\r\n')], {
      type: 'text/csv;charset=utf-8',
    }),
  )
  link.download = name
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 30000)
}
