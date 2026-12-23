// Optional art preparation, after scripts/fitting.py. Run in an offline
// browser so the texture codec is the same as in the desktop app.
import { createHash } from 'node:crypto'
import { readFile, writeFile, mkdir } from 'node:fs/promises'
import { join } from 'node:path'
import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'

const work = process.argv[2]
if (!work) throw Error('Pass the working directory of scripts/fitting.py')
const dest = process.argv[3] || 'art/fitting'
await mkdir(dest, { recursive: true })
async function read(name) {
  return JSON.parse(await readFile(join(work, name + '.json'), 'utf8'))
}
const index = await read('stage')
const shapes = await read('shapes')
const textures = await read('textures')
const name = (prefix, i, ext) => prefix + '-' + String(i).padStart(2, '0') + '.' + ext
index.files = {}
async function save(file, data) {
  assert.ok(data.length > 0 && data.length <= 2 * 1024 * 1024)
  index.files[file] = createHash('sha256').update(data).digest('hex')
  await writeFile(join(dest, file), data)
}

// One record per distinct surface. Whole records stay together so each
// chunk can be checked independently, including its triangle indices.
const groups = []
let bytes = 0
for (const shape of shapes) {
  const data = Buffer.from(shape, 'base64')
  if (!groups.length || bytes + data.length > 1024 * 1024) {
    bytes = 0
    groups.push([])
  }
  groups.at(-1).push(data)
  bytes += data.length
}
for (const [i, group] of groups.entries())
  await save(name('surface', i, 'mesh'), Buffer.concat(group))

// Chromium can append a redundant sRGB monitor profile to a canvas.
// Keep the art checks strict and never publish local ICC metadata.
function plate(base64) {
  const data = Buffer.from(base64, 'base64')
  if (data.toString('ascii', 12, 16) !== 'VP8X' || !(data[20] & 32)) return data
  assert.equal(data.toString('ascii', 30, 34), 'ICCP')
  const length = data.readUInt32LE(34)
  const clean = Buffer.concat([data.subarray(0, 30), data.subarray(38 + length + length % 2)])
  clean.writeUInt32LE(clean.length - 8, 4)
  clean[20] &= ~32
  return clean
}

const browser = await chromium.launch({
  channel: process.env.FOREVERLENS_BROWSER || 'msedge',
  headless: true,
  args: ['--disable-background-networking'],
})
try {
  const page = await browser.newPage({ offline: true })
  const { pages, tiles } = await page.evaluate(async (images) => {
    const size = 1024
    const tiles = {}
    const pages = []
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = size
    const ctx = canvas.getContext('2d')
    function finish() {
      const url = canvas.toDataURL('image/webp', 0.95)
      if (!url.startsWith('data:image/webp;base64,')) throw Error('Missing WebP encoder')
      pages.push(url.split(',')[1])
      ctx.clearRect(0, 0, size, size)
    }
    const inputs = await Promise.all(Object.entries(images).map(async ([id, data]) => {
      const img = new Image()
      img.src = 'data:image/webp;base64,' + data
      await img.decode()
      return { id, img, w: img.width, h: img.height }
    }))
    inputs.sort((a, b) => b.h - a.h || b.w - a.w || Number(a.id) - Number(b.id))
    let x = 0, y = 0, row = 0
    for (const { id, img, w, h } of inputs) {
      if (w > size || h > size) throw Error('Oversized tile ' + id)
      if (x + w > size) { y += row; x = row = 0 }
      if (y + h > size) { finish(); x = y = row = 0 }
      tiles[id] = [pages.length, x, y, w, h]
      ctx.drawImage(img, x, y)
      row = Math.max(h, row)
      x += w
    }
    if (row) finish()
    return { pages, tiles }
  }, textures)
  index.tiles = tiles
  for (const [i, data] of pages.entries())
    await save(name('plate', i, 'webp'), plate(data))
  console.log(shapes.length, 'surfaces,', Object.keys(tiles).length, 'tiles on', pages.length, 'plates')
} finally {
  await browser.close()
}
await writeFile(join(dest, 'index.json'), JSON.stringify(index) + '\n')
