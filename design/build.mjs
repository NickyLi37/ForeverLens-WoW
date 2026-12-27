// Draws the design boards into design/shots/:
//   node design/build.mjs              every board
//   node design/build.mjs a1 d5-gaps   the boards whose id begins like this
// FL_BROWSER names a Chromium-based browser, otherwise Microsoft Edge is used. Nothing comes from
// the network: a page is a local file and takes its pictures from art/. The pages stay in
// test-results/design/, so that a browser can open them and measure in them.
import encode, { init } from '@jsquash/webp/encode.js'
import { chromium } from 'playwright-core'
import { PNG } from 'pngjs'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { boards } from './index.mjs'

const root = new URL('../', import.meta.url)
const pages = new URL('test-results/design/', root)
const shots = new URL('shots/', import.meta.url)
const names = process.argv.slice(2)
const wanted = boards.filter(({ id }) => !names.length || names.some((name) => id.startsWith(name)))
if (!wanted.length)
  throw Error('No board begins like this. There are: ' + boards.map(({ id }) => id).join(', '))

/** The rules a page of both apps begins with. What a part looks like is written on the part. */
const reset = 'body{margin:0;background:#0b0b0e}' +
  'button{margin:0;padding:0;border:0;background:none;color:inherit;font:inherit;text-align:inherit}'
const page = ({ title, body }) => `<!doctype html>
<html lang="zh-CN">
<head><meta charset="utf-8"><title>${title}</title><base href="../../"><style>${reset}</style></head>
<body>${body()}</body>
</html>
`

const wasm = new URL(import.meta.resolve('@jsquash/webp/codec/enc/webp_enc_simd.wasm'))
await init(await WebAssembly.compile(await readFile(wasm)))
await mkdir(pages, { recursive: true })
await mkdir(shots, { recursive: true })
// Without the graphics card a board that did not change gives the same bytes again.
const browser = await chromium.launch({
  ...(process.env.FL_BROWSER ? { executablePath: process.env.FL_BROWSER } : { channel: 'msedge' }),
  headless: true,
  args: ['--disable-background-networking', '--disable-gpu'],
})

/** The board as a WebP picture. A board without h is a page and as high as its content. */
async function draw({ id, w, h }, address, [deviceScaleFactor, quality]) {
  const context = await browser.newContext({
    viewport: { width: w, height: h || 900 },
    deviceScaleFactor,
    colorScheme: 'dark',
    offline: true,
    serviceWorkers: 'block',
  })
  const tab = await context.newPage()
  await tab.goto(address)
  // a picture that is missing or text that needs more room than the board has must not go unseen
  const [width, height, broken] = await tab.evaluate(() => [
    document.documentElement.scrollWidth,
    document.documentElement.scrollHeight,
    [...document.images].filter((image) => !image.naturalWidth).map((image) => image.getAttribute('src')),
  ])
  if (broken.length) throw Error(id + ': no picture ' + broken.join(', '))
  if (width > w || (h && height > h))
    throw Error(`${id}: ${width} x ${height} do not fit in ${w} x ${h || 'any height'}`)
  const { width: columns, height: rows, data } = PNG.sync.read(await tab.screenshot({ fullPage: !h }))
  await context.close()
  const picture = await encode({ width: columns, height: rows, data }, { quality, use_sharp_yuv: 1 })
  return { picture: Buffer.from(picture), size: `${w} x ${height}`, scale: deviceScaleFactor }
}

// Every label has to be readable at its own size, and all pictures together have to stay small. So a
// page with many pictures in it is stored a little smaller: the first of these that fits is taken.
const LIMIT = 250 * 1024
const TRIES = [[2, 90], [1.5, 90], [1.5, 80]]
try {
  for (const board of wanted) {
    const file = new URL(board.id + '.html', pages)
    await writeFile(file, page(board))
    let shot
    for (const way of TRIES) {
      shot = await draw(board, file.href, way)
      if (shot.picture.length <= LIMIT) break
    }
    await writeFile(new URL(board.id + '.webp', shots), shot.picture)
    const { picture, size, scale } = shot
    const weight = Math.round(picture.length / 1024) + ' KB'
    console.log(board.id.padEnd(20), size.padEnd(12), (scale + 'x').padEnd(5), weight)
  }
} finally {
  await browser.close()
}
