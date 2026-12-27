// Every board, in the order of the file names. The build and tests/design.test.mjs begin here.
import { readdir } from 'node:fs/promises'

const folder = new URL('boards/', import.meta.url)
const files = (await readdir(folder)).filter((name) => name.endsWith('.mjs')).sort()
const modules = await Promise.all(files.map((name) => import(new URL(name, folder))))
/** id, title, the size, body: the markup. A board without h is a page and as high as its content. */
export const boards = modules.flatMap((module, i) =>
  module.default.map((board) => ({ file: files[i], ...board })))
