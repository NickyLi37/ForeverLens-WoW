// The fitting room is part of the offline report. Validate the same bytes
// in the Git index, in a working tree and in the packaged application.
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readdirSync, readFileSync } from 'node:fs'
import { readMotion } from './motion.mjs'
import { checkImage } from './artwork.mjs'

const directory = 'art/fitting/'
export const fittingFile = /^art\/fitting\/(?:surface-\d{2}\.mesh|plate-\d{2}\.webp)$/
const range = (value, end) => Number.isInteger(value) && value >= 0 && value < end

// Per surface: counts, eight signed 16-bit components per vertex, then
// local triangle indices. No named chunks or trailing bytes are accepted.
export function readSurfaces(data, parts) {
  let offset = 0
  while (offset < data.length) {
    const count = data.readUInt16LE(offset), indices = data.readUInt16LE(offset + 2)
    const start = offset + 4 + count * 16, end = start + indices * 2
    assert.ok(count >= 3 && indices >= 3 && !(indices % 3) && end <= data.length, 'Surface bounds')
    for (let j = start; j < end; j += 2) assert.ok(data.readUInt16LE(j) < count, 'Triangle bounds')
    parts.push(data.subarray(offset, end))
    offset = end
  }
}

// Chromium can append a redundant sRGB monitor profile to a canvas.
// Keep the art checks strict and never publish local ICC metadata.
export function withoutProfile(data) {
  if (data.toString('ascii', 12, 16) !== 'VP8X' || !(data[20] & 32)) return data
  assert.equal(data.toString('ascii', 30, 34), 'ICCP')
  const length = data.readUInt32LE(34)
  const clean = Buffer.concat([data.subarray(0, 30), data.subarray(38 + length + length % 2)])
  clean.writeUInt32LE(clean.length - 8, 4)
  clean[20] &= ~32
  return clean
}

function expected(best, displays) {
  const slots = [0, 2, 3, 4, 5, 6, 7, 8, 9, 14, 15, 16]
  const looks = new Map()
  const items = new Set()
  for (const set of best.sets)
    for (const ids of [set.items, set.prep].filter(Boolean))
      for (const side of [false, true]) {
        const used = slots.map((i) => (side && best.horde[ids[i]]) || ids[i] || 0)
        const ranged = !/^(?:shaman|druid|paladin)\//.test(set.id)
        for (const [j, id] of used.entries()) {
          if (!id) continue
          items.add(id)
          if (j === 11 && !ranged) assert.equal(displays[id], 0, 'Relic ' + id)
          else assert.ok(Number.isInteger(displays[id]) && displays[id] > 0, 'Missing appearance ' + id)
        }
        looks.set(used.join('-'), ranged)
      }
  assert.deepEqual(new Set(Object.keys(displays).map(Number)), items, 'Stale appearance IDs')
  return looks
}

export function readFitting(staged) {
  const text = (p) => staged ? staged.get(p) : readFileSync(p, 'utf8')
  const index = JSON.parse(text(directory + 'index.json'))
  const paths = staged ? [...staged.keys()].filter((p) => p.startsWith(directory)).map((p) => p.slice(directory.length))
    : readdirSync(directory)
  assert.deepEqual(paths.sort(), [...Object.keys(index.files), 'index.json'].sort(), 'Fitting room inventory')
  const surfaces = [], plates = []
  for (const file of Object.keys(index.files).sort()) {
    const path = directory + file
    assert.ok(fittingFile.test(path), path)
    const data = staged ? staged.get(path) : readFileSync(path)
    if (path.endsWith('.mesh')) readSurfaces(data, surfaces)
    else {
      assert.equal(file, 'plate-' + String(plates.length).padStart(2, '0') + '.webp')
      checkImage(path, data)
      plates.push(data)
    }
    assert.equal(createHash('sha256').update(data).digest('hex'), index.files[file], path)
  }
  const looks = expected(JSON.parse(text('src/gear/best.json')), index.displays)
  assert.deepEqual(new Set(Object.keys(index.wardrobe)), new Set(looks.keys()), 'Regenerate the BiS fitting room')
  const presets = Array.from({ length: 16 }, (_, i) => i + 1).concat(218, 219)
  const geometry = new Set(), paints = new Set()
  for (const m of index.mounts) assert.ok(m.length === 12 && m.every(Number.isFinite))
  for (const [key, ranged] of looks) {
    const options = index.wardrobe[key]
    assert.deepEqual(Object.keys(options).map(Number), presets, key)
    for (const { skin, body, hands, ranged: weapon } of Object.values(options)) {
      assert.ok(body.length && hands.length && skin.length)
      assert.equal(!!weapon.length, ranged, 'Ranged appearance ' + key)
      for (const [id, x, y, w, h] of skin) {
        assert.ok(range(x, 1024) && range(y, 1024) && w > 0 && h > 0 && x + w <= 1024 && y + h <= 1024)
        paints.add(id)
      }
      for (const [shape, tile, mount, mode] of [...body, ...hands, ...weapon]) {
        assert.ok(range(shape, surfaces.length) && range(mount, index.mounts.length) && range(mode, 32))
        geometry.add(shape)
        if (tile) paints.add(tile)
      }
    }
  }
  assert.equal(geometry.size, surfaces.length, 'Unused surfaces')
  assert.deepEqual(paints, new Set(Object.keys(index.tiles).map(Number)), 'Missing or unused materials')
  for (const [n, x, y, w, h] of Object.values(index.tiles))
    assert.ok(range(n, plates.length) && range(x, 1024) && range(y, 1024) && w > 0 && h > 0 && x + w <= 1024 && y + h <= 1024)
  const motion = readMotion({ index, surfaces }, staged)
  return { index, surfaces, plates, motion }
}

// Separate inert nodes keep large meshes out of the JS parser. The app
// decodes only what the displayed character uses.
export function fittingMarkup() {
  const { index, surfaces, plates, motion } = readFitting()
  const tag = (id, data) => '<script type="text/plain" id="fitting/' + id + '">' + data + '</script>'
  return [
    tag('index', JSON.stringify({ wardrobe: index.wardrobe, tiles: index.tiles, mounts: index.mounts }).replaceAll('<', '\\u003c')),
    ...motion.flatMap(({ id, meta, zipped }) => [
      tag('rig' + id, JSON.stringify(meta)), tag('motion' + id, zipped.toString('base64')),
    ]),
    ...plates.map((data, n) => tag('p' + n, 'data:image/webp;base64,' + data.toString('base64'))),
    ...surfaces.map((data, n) => tag('s' + n, data.toString('base64'))),
  ].join('')
}
