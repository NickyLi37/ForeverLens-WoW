// Offline texture build. All portraits and scenes come from the same full
// library. Native frames only load the textures visible on the current page.
import { Resvg } from '@resvg/resvg-js'
import decode, { init } from '@jsquash/webp/decode.js'
import { PNG } from 'pngjs'
import { readFile, writeFile, readdir } from 'node:fs/promises'
import './art/profile.mjs'
import { catalog, raidZones, zoneArtKey } from './src/catalog.ts'
import { classes } from './src/analysis.ts'

const root = 'addon/ForeverLens/'
const zones = JSON.parse(await readFile('art/banners/index.json', 'utf8'))
const raids = raidZones.map(zoneArtKey)
const icons = new Map((await readdir('art/boss')).map((f) => [f.split('.')[0], f]))
const wasm = new URL(import.meta.resolve('@jsquash/webp/codec/dec/webp_dec.wasm'))
await init(await WebAssembly.compile(await readFile(wasm)))

async function texture(name, w, h, rgba) {
  if (rgba.length !== 4 * w * h) throw Error('Invalid dimensions for ' + name)
  const output = Buffer.alloc(18 + rgba.length)
  output[2] = 2
  output.writeUInt16LE(w, 12)
  output.writeUInt16LE(h, 14)
  output[16] = 32
  output[17] = 0x28
  for (let i = 0; i < rgba.length; i += 4) {
    // resvg returns premultiplied RGBA. TGA expects straight BGRA.
    const a = rgba[i + 3]
    if (!a) continue
    const k = 255 / a
    output[i + 18] = Math.min(255, Math.round(rgba[i + 2] * k))
    output[i + 19] = Math.min(255, Math.round(rgba[i + 1] * k))
    output[i + 20] = Math.min(255, Math.round(rgba[i] * k))
    output[i + 21] = a
  }
  await writeFile(root + name + '.tga', output)
}
function raster(w, h, body) {
  const svg =
    '<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="' +
    w +
    '" height="' +
    h +
    '">' +
    body +
    '</svg>'
  return new Resvg(svg, { font: { loadSystemFonts: false } }).render().pixels
}
const pngURL = (picture) =>
  'data:image/png;base64,' + PNG.sync.write(picture, { deflateLevel: 1 }).toString('base64')
async function picture(key, path, model = false) {
  if (!path || path.endsWith('/undefined')) throw Error('Missing artwork for ' + key)
  const raw = await readFile(path)
  if (path.endsWith('.webp')) {
    const { width, height, data } = await decode(raw)
    return pngURL({ width, height, data: Buffer.from(data) })
  }
  if (model && path.endsWith('.png')) {
    const image = PNG.sync.read(raw)
    const { width, height, data } = image
    let x1 = width,
      x2 = -1,
      y1 = height,
      y2 = -1
    for (let p = 0; p < width * height; p++) {
      if (data[4 * p + 3] < 64) continue
      const x = p % width,
        y = Math.floor(p / width)
      x1 = Math.min(x1, x)
      x2 = Math.max(x2, x)
      y1 = Math.min(y1, y)
      y2 = Math.max(y2, y)
    }
    if (x2 < x1) throw Error('Empty portrait ' + path)
    const tile = new PNG({ width: x2 - x1 + 1, height: y2 - y1 + 1 })
    PNG.bitblt(image, tile, x1, y1, tile.width, tile.height, 0, 0)
    return pngURL(tile)
  }
  return (
    'data:image/' + (path.endsWith('.png') ? 'png' : 'jpeg') + ';base64,' + raw.toString('base64')
  )
}
const image = (url, w, h, align = 'xMidYMid') =>
  '<image width="' +
  w +
  '" height="' +
  h +
  '" preserveAspectRatio="' +
  align +
  ' slice" xlink:href="' +
  url +
  '"/>'
for (const key of Object.keys(zones)) {
  const raid = raids.includes(key)
  const path = 'art/banners/' + key + '.webp'
  const source = await picture('zones/' + key, raid ? 'art/raids/' + key + '.jpg' : path)
  const h = raid ? 256 : 128
  await texture('Scene' + key, 512, h, raster(512, h, image(source, 512, h)))
}
const dungeon = catalog.filter((b) => !b.raid)
if (dungeon.length > 256) throw Error('Expand DungeonFaces in addon-art and Panel.lua')
function blit(atlas, i, src) {
  for (let y = 0; y < 32; y++) {
    const p = ((Math.floor(i / 16) * 32 + y) * 512 + (i % 16) * 32) * 4
    atlas.set(src.subarray(y * 128, y * 128 + 128), p)
  }
}
for (let page = 0; page < 2; page++) {
  const atlas = Buffer.alloc(512 * 256 * 4)
  for (const [i, b] of dungeon.slice(page * 128, page * 128 + 128).entries()) {
    const model = b.iconKind === 'model'
    const url = await picture(
      'boss/' + b.encounter,
      'art/boss/' + icons.get(String(b.encounter)),
      model,
    )
    const background = '<rect width="32" height="32" fill="#162336"/>'
    blit(atlas, i, raster(32, 32, background + image(url, 32, 32, model ? 'xMidYMin' : 'xMidYMid')))
  }
  await texture('DungeonFaces' + (page + 1), 512, 256, atlas)
}
const glyphs = Buffer.alloc(512 * 64 * 4)
for (const [i, key] of Object.keys(classes).entries()) {
  const url = await picture('class/' + key, 'art/class/' + key + '.jpg')
  blit(glyphs, i, raster(32, 32, image(url, 32, 32)))
}
// Hand drawn on a 24px grid in the same order as F.metrics, followed by Review and navigation.
const symbols = [
  'M5 19L19 5M10 20l-6-6m7 0 6 6M5 5l4 4m5-3 6-3-3 6M3 3l5 1-4 4zM14 20l6-6',
  'M9 3h6v6h6v6h-6v6H9v-6H3V9h6z',
  'M12 2l8 3v6q0 6-8 11-8-5-8-11V5zM12 6v6m0 4v.2',
  'M3 5l9-3 9 3v6q-1 7-9 11-8-4-9-11zM12 7v9m-4-4h8',
  'M4 4l16 16M3 11a9 9 0 0 0 10 10M7 4a9 9 0 0 1 13 13',
  'M12 2l2.6 7.4L22 12l-7.4 2.6L12 22l-2.6-7.4L2 12l7.4-2.6zM19 2v4m-2-2h4',
  'M8 21v-4q-5-1-5-7a9 8 0 0 1 18 0q0 6-5 7v4zM8 10v2m8-2v2m-4 6v3',
  'M3 7l5-4 5 4M8 4v7q0 6 6 6h6m-4-4 4 4-4 4M3 21l18-18',
  'M3 20V11m6 9V5m6 15v-6M3 6l5-4 6 5 7-4M17 18l2 2 3-4',
  'M3 7l9-5 9 5-9 5zM3 12l9 5 9-5M3 17l9 5 9-5',
  'M3 4q5-2 9 1 4-3 9-1v16q-4-2-9 1-5-3-9-1zM12 5v16',
  'M3 17l3-11 6 6 6-6 3 11zM5 21h14',
  'M3 4h18v13H3zM8 21h8m-4-4v4M7 13l3-4 4 2 3-4',
  'M6 6a8 8 0 1 1-2 9M6 2v5H1M12 8v5l4 2',
  'M6 6l12 12M6 18 18 6',
  'M12 3a9 9 0 1 1 0 18 9 9 0 1 1 0-18M8 11a4 4 0 1 1 8 0 4 4 0 1 1-8 0M5 18q7-6 14 0',
]
// Seven tiles beside the classes hold the controls: caret, settings, check,
// fold, previous, next and search.
const controls = [
  'M6 9l6 6 6-6',
  'M4 6h4m4 0h8M4 12h10m4 0h2M4 18h2m4 0h10M12 6a2 2 0 1 1-4 0 2 2 0 1 1 4 0M18 12a2 2 0 1 1-4 0 2 2 0 1 1 4 0M10 18a2 2 0 1 1-4 0 2 2 0 1 1 4 0',
  'M5 12l5 5 9-10',
  'M6 15l6-6 6 6',
  'M15 5l-7 7 7 7',
  'M9 5l7 7-7 7',
  'M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0M15 15l6 6',
]
for (const [i, path] of [...controls, ...symbols].entries()) {
  const line =
    '<path transform="scale(1.33333)" fill="none" stroke="white" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" d="' +
    path +
    '"/>'
  blit(glyphs, 9 + i, raster(32, 32, line))
}
await texture('Glyphs', 512, 64, glyphs)
// Two alpha tiles for the mask comparison on the /fl lab page: a circle and a
// rounded square, away from the corner so the test uses real atlas coordinates.
// The panel itself draws no masks.
const shapes = [
  [2, 2, 60, 60, 30],
  [66, 2, 60, 60, 8],
]
const panels = shapes
  .map(
    ([x, y, w, h, radius]) =>
      `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${radius}" fill="white"/>`,
  )
  .join('')
await texture('Shapes', 128, 64, raster(128, 64, panels))
