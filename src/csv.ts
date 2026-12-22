import { csvCell } from './finder.ts'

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
