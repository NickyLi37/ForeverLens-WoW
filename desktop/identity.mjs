// The in-app mark stays transparent: an open gold ribbon whose right loop holds a lens.
// The desktop and addon launchers share desktop/emblem.mjs.
import { readFile } from 'node:fs/promises'

export const mark = await readFile(new URL('./mark.svg', import.meta.url), 'utf8')
export const dayMark = mark.replaceAll('#8ACDF5', '#115C91').replaceAll('#F1BD6B', '#985414')
export const svgURL = (svg) => 'data:image/svg+xml;base64,' + Buffer.from(svg).toString('base64')
