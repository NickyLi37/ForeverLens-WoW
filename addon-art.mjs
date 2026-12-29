// Offline texture build. All portraits and scenes come from the same full
// library. Native frames only load the textures visible on the current page.
import { nga, github } from './desktop/linkMarks.mjs'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import * as Lucide from 'lucide-react'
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
// The desktop and addon share the exact Lucide components. Rasterize them
// once at build time, preserving the atlas slots consumed by Widgets.lua.
// The metric order is shared with F.metrics.
const symbols = [
  Lucide.Swords,
  Lucide.HeartPulse,
  Lucide.ShieldAlert,
  Lucide.ShieldPlus,
  Lucide.Ban,
  Lucide.Sparkles,
  Lucide.Skull,
  Lucide.Flame,
  Lucide.ChartNoAxesCombined,
  Lucide.Layers,
  Lucide.BookOpen,
  Lucide.Crown,
  Lucide.Monitor,
  Lucide.RefreshCw,
  Lucide.X,
  Lucide.CircleUserRound,
]
// Seven tiles beside the classes hold the controls: caret, settings, check,
// fold, previous, next and search.
const controls = [
  Lucide.ChevronDown,
  Lucide.Settings2,
  Lucide.Check,
  Lucide.ChevronUp,
  Lucide.ChevronLeft,
  Lucide.ChevronRight,
  Lucide.Search,
]
// Sidebar, appearance and dressing room actions. Keep this order in Widgets.lua.
const navigation = [
  Lucide.List,
  Lucide.LibraryBig,
  Lucide.Shirt,
  Lucide.Network,
  Lucide.Sun,
  Lucide.Moon,
  Lucide.FileText,
  Lucide.CircleHelp,
  'M4 8l3 3-3 3M20 8l-3 3 3 3M8 18q4 3 8 0M8 5q4-3 8 0',
  Lucide.ShieldOff,
  Lucide.RotateCcw,
  Lucide.House,
  'M5 2h14v8H5zM4 14h16v8H4zM9 6h6M9 18h6',
  Lucide.Eye,
  Lucide.Download,
  Lucide.Box,
  Lucide.Droplet,
  Lucide.Copy,
  Lucide.Monitor,
  Lucide.Info,
  Lucide.TriangleAlert,
  Lucide.Pause,
  Lucide.Gem,
  Lucide.EyeOff,
]
// What came later stands at the end of the sheet: a place without a log, who fell after whom,
// enemies, sending advice, and the advice itself.
const reports = [
  Lucide.Ban,
  Lucide.ArrowRight,
  Lucide.Crosshair,
  Lucide.Megaphone,
  Lucide.Lightbulb,
]
const line = (symbol) => {
  if (typeof symbol !== 'string') {
    const svg = renderToStaticMarkup(createElement(symbol, { size: 32, color: 'white', strokeWidth: 1.9 }))
    return new Resvg(svg, { font: { loadSystemFonts: false } }).render().pixels
  }
  return raster(
    32,
    32,
    '<path transform="scale(1.33333)" fill="none" stroke="white" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" d="' +
      symbol +
      '"/>',
  )
}
for (const [i, path] of [...controls, ...symbols, ...navigation].entries()) blit(glyphs, 9 + i, line(path))
for (const [i, path] of reports.entries()) blit(glyphs, 64 - reports.length + i, line(path))
// Names/coordinates in Widgets.lua. Keep the original blue NGA background.
// GitHub's white silhouette takes the text colour in each theme.
blit(glyphs, 56, raster(32, 32, image(nga, 32, 32)))
blit(glyphs, 57, raster(32, 32, image(svgURL(github), 32, 32)))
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
