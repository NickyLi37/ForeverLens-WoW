// Offline texture build. All portraits and scenes come from the same full
// library. Native frames only load the textures visible on the current page.
import { Resvg } from '@resvg/resvg-js'
import { mark, dayMark, svgURL } from './desktop/identity.mjs'
import decode, { init } from '@jsquash/webp/decode.js'
import { PNG } from 'pngjs'
import { readFile, writeFile, readdir } from 'node:fs/promises'
import './art/profile.mjs'
import { catalog, raidZones, zoneArtKey } from './src/catalog.ts'
import { classes } from './src/analysis.ts'
import { specArt } from './src/specArt.ts'
import profiles from './src/gear/best.json' with { type: 'json' }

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
// Keep the transparent character separate from the background. It is
// only visible when the game cannot show the player's dressing room.
const heroes = [...new Set(profiles.sets.map((set) => set.id.split('/')[0]))]
for (const [i, name] of heroes.entries()) {
  const key = 'heroes/' + name
  const url = await picture(key, 'art/' + key + '.png')
  await texture('Hero' + (i + 1), 512, 512, raster(512, 512,
    '<image width="512" height="512" preserveAspectRatio="xMidYMid meet" xlink:href="' + url + '"/>'))
}
// One texture per spec. Only the selection is bound to a frame at runtime.
for (const [i, set] of profiles.sets.entries()) {
  const { key } = specArt(set.id)
  const url = await picture(key, 'art/' + key + '.jpg')
  await texture('Spec' + (i + 1), 512, 256, raster(512, 256, image(url, 512, 256, 'xMaxYMid')))
}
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
const glyphs = Buffer.alloc(512 * 128 * 4)
for (const [i, key] of Object.keys(classes).entries()) {
  const url = await picture('class/' + key, 'art/class/' + key + '.jpg')
  blit(glyphs, i, raster(32, 32, image(url, 32, 32)))
}
// Hand drawn on a 24px grid in the same order as F.metrics, followed by Review and navigation.
const symbols = [
  'M5 19L19 5M10 20l-6-6m7 0 6 6M5 5l4 4m5-3 6-3-3 6M3 3l5 1-4 4zM14 20l6-6',
  'M12 21l-8-8a5 5 0 0 1 8-7 5 5 0 0 1 8 7zM4 12.5h5l1.5-3 2.5 6 1.5-3H18',
  'M12 2l8 3v6q0 6-8 11-8-5-8-11V5zM12 6v6m0 4v.2',
  'M3 5l9-3 9 3v6q-1 7-9 11-8-4-9-11zM12 7v9m-4-4h8',
  'M4 4l16 16M3 11a9 9 0 0 0 10 10M7 4a9 9 0 0 1 13 13',
  'M12 2l2.6 7.4L22 12l-7.4 2.6L12 22l-2.6-7.4L2 12l7.4-2.6zM19 2v4m-2-2h4',
  'M8 21v-4q-5-1-5-7a9 8 0 0 1 18 0q0 6-5 7v4zM8 10v2m8-2v2m-4 6v3',
  'M12 22a7 7 0 0 1-7-7q0-3 2-5 .5 2.5 2.5 3Q8 7 13 2q0 4 3 7t3 6a7 7 0 0 1-7 7z',
  'M3 20V11m6 9V5m6 15v-6M3 6l5-4 6 5 7-4M17 18l2 2 3-4',
  'M3 7l9-5 9 5-9 5zM3 12l9 5 9-5M3 17l9 5 9-5',
  'M3 4q5-2 9 1 4-3 9-1v16q-4-2-9 1-5-3-9-1zM12 5v16',
  'M3 17l3-11 6 6 6-6 3 11zM5 21h14',
  'M3 4h18v13H3zM8 21h8m-4-4v4M7 13l3-4 4 2 3-4',
  'M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8M21 3v5h-5M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16M8 16H3v5',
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
// Sidebar, appearance and dressing room actions. Keep this order in Widgets.lua.
const navigation = [
  'M3 5h2m4 0h12M3 12h2m4 0h12M3 19h2m4 0h12',
  'M4 4v16M9 4v16M14 5l5 14M6 4h1m3 1h1',
  'M3 8l5-4 2 1a2 2 0 0 0 4 0l2-1 5 4-3 5-2-1v9H8v-9l-2 1z',
  'M10 3h4v4h-4zM3 17h5v4H3zM16 17h5v4h-5zM12 7v5H5.5v5m6.5-5h6.5v5',
  'M16 12a4 4 0 1 1-8 0 4 4 0 1 1 8 0M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5',
  'M20.5 15.2A9 9 0 1 1 8.8 3.5 9 9 0 0 0 20.5 15.2Z',
  'M5 2h9l5 5v15H5zM14 2v6h5M9 12h6m-6 5h4',
  'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M9 9a3 3 0 1 1 4 2.8q-1 .5-1 2M12 17v.15',
  'M4 8l3 3-3 3M20 8l-3 3 3 3M8 18q4 3 8 0M8 5q4-3 8 0',
  'M2 2l20 20M5 5L4 6v5q0 7 8 11 3-1 5-4M9 3l3-1 8 4v5l-.5 3',
  'M3 2v6h6M3 8a9 9 0 1 1 0 8',
  'M4 8l8-5 8 5v12H4zM9 20v-8h6v8',
  'M5 2h14v8H5zM4 14h16v8H4zM9 6h6M9 18h6',
  'M2 12q10-14 20 0-10 14-20 0M15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
  'M8 4h8M11 4v13m-5-4 5 5 5-5M3 19v2h18v-2',
  'M3 7l9-4 9 4v10l-9 4-9-4zM3 7l9 4 9-4m-9 4v10m-4-16 9 4',
  'M12 2C10 6 5 10 5 14a7 7 0 1 0 14 0C19 10 14 6 12 2ZM8.5 14a3.5 3.5 0 0 0 3.5 3.5',
  'M9 9h12v12H9zM5 15H3V3h12v2',
  'M3 4h18v12H3zM8 20h8m-4-4v4',
  'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M12 11v6M12 7v.15',
  'M12 3l10 18H2zM12 10v5M12 18v.15',
  'M7.6 6v12M8.9 6v12M15.1 6v12M16.4 6v12',
  'M6 3h12l4 6-10 12L2 9zM2 9h20M12 21L8 9l4-6 4 6z',
  'M2 2l20 20M9.5 5.4q7.5-1.6 12.5 6.6-1.3 2-3 3.4M6 7.5Q3.7 9 2 12q5.6 8.3 13.5 6M10 10a3 3 0 0 0 4 4',
]
// What came later stands at the end of the sheet: a place without a log, who fell after whom,
// enemies, sending advice, and the advice itself.
const reports = [
  'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M5.6 5.6l12.8 12.8',
  'M4 12h15M13 6l6 6-6 6',
  'M12 3a9 9 0 1 1 0 18 9 9 0 1 1 0-18M12 1.5V7M12 17v5.5M1.5 12H7M17 12h5.5',
  'M3 10.5 20 5v14L3 13.5zM7 14.8V18a2.5 2.5 0 0 0 5 .5v-2',
  'M9 18h6M10 21.5h4M9 18q0-2-1.5-3.5a6.5 6.5 0 1 1 9 0Q15 16 15 18',
]
const line = (path) =>
  raster(
    32,
    32,
    '<path transform="scale(1.33333)" fill="none" stroke="white" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" d="' +
      path +
      '"/>',
  )
for (const [i, path] of [...controls, ...symbols, ...navigation].entries()) blit(glyphs, 9 + i, line(path))
for (const [i, path] of reports.entries()) blit(glyphs, 64 - reports.length + i, line(path))
await texture('Glyphs', 512, 128, glyphs)

// A few stretchable fills, drawn at 2x. Reuse the exact application ribbon
// in both themes. A transparent gutter isolates the cells at fractional UI scales.
const surface = (x, y, w, h, radius) =>
  '<rect x="' + x + '" y="' + y + '" width="' + w + '" height="' + h + '" rx="' + radius + '" fill="white"/>'
await texture('Skin', 512, 256, raster(512, 256, [
  surface(4, 4, 64, 64, 10), surface(76, 4, 160, 64, 10), surface(244, 4, 264, 64, 10),
  surface(4, 76, 432, 72, 10), surface(444, 76, 64, 64, 32),
  surface(264, 156, 244, 32, 5), surface(264, 196, 244, 56, 4),
  ...[mark, dayMark].map((svg, i) =>
    '<image x="' + (4 + i * 128) + '" y="168" width="120" height="70" xlink:href="' + svgURL(svg) + '"/>'),
].join('')))
