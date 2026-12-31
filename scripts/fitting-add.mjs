// Adds the pieces that a changed gear list needs to the fitting room, from the client's own files.
//
//   node scripts/fitting-add.mjs ../fitting-files --fetch
//
// scripts/fitting.py bakes the whole pack and needs every model for that. This script keeps the pack
// and exchanges pieces in a look it already holds: armor textures, shoulders and weapons. It stops where
// a piece would change the body itself or has one model for each race. Tables and files come by number
// from wago.tools and stay in the directory given, outside the repository.
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { setTimeout as pause } from 'node:timers/promises'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright-core'
import { outfitKey } from '../src/fitting.ts'
import { parseCSV } from './gamedata.mjs'
import { readFitting, readSurfaces, withoutProfile } from './fitting.mjs'

const root = 'art/fitting/'
const itemTables = [
  'Item', 'ItemModifiedAppearance', 'ItemAppearance', 'ItemDisplayInfo', 'ItemDisplayInfoMaterialRes',
  'TextureFileData', 'ComponentTextureFileData', 'ModelFileData', 'ComponentModelFileData',
]

/** The chunks of a client file by their four letters. */
function chunks(data) {
  const found = {}
  for (let at = 0; at + 8 <= data.length;) {
    const size = data.readUInt32LE(at + 4)
    found[data.toString('latin1', at, at + 4)] = data.subarray(at + 8, at + 8 + size)
    at += 8 + size
  }
  return found
}
export const skinOf = (model) => chunks(model).SFID.readUInt32LE(0)

// Affine transforms as rows of four numbers.
const still = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0]
const turn = (m, v, moved = 1) => [0, 4, 8].map((i) => m[i] * v[0] + m[i + 1] * v[1] + m[i + 2] * v[2] + m[i + 3] * moved)
function join(a, b) {
  const columns = [0, 1, 2, 3].map((j) => turn(a, [b[j], b[j + 4], b[j + 8]], j === 3 ? 1 : 0))
  return [0, 1, 2].flatMap((i) => columns.map((c) => c[i]))
}
function rotation(q) {
  const [x, y, z, w] = q.map((v) => v / Math.hypot(...q))
  return [
    1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w),
    2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w),
    2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y),
  ]
}
// The packs were rounded by NumPy: halves go to the even number.
const even = (v) => {
  const n = Math.round(v)
  return Math.abs(v % 1) === .5 && n % 2 ? n - 1 : n
}

/**
 * The surfaces of a weapon or shoulder in its first pose, in the format of the pack: counts, eight
 * signed 16-bit values for each vertex, triangles. The same steps as Model in scripts/fitting.py.
 */
export function surfacesOf(model, skin) {
  const file = chunks(model), data = file.MD21
  assert.ok(data && !file.SKID, 'Not a simple model')
  const head = (n) => data.readUInt32LE(n * 4)
  const sequence = head(9) ? Math.max(0, data.readInt16LE(head(10))) : 0
  const first = (at, size, read, otherwise) => {
    const count = data.readUInt32LE(at + 12), list = data.readUInt32LE(at + 16)
    const n = data.readInt16LE(at + 2) !== -1 || count === 1 ? 0 : sequence
    if (n >= count || !data.readUInt32LE(list + n * 8)) return otherwise
    const start = data.readUInt32LE(list + n * 8 + 4)
    return Array.from({ length: size }, (_, i) => read(start, i))
  }
  const float = (at, i) => data.readFloatLE(at + i * 4)
  const short = (at, i) => {
    const v = data.readInt16LE(at + i * 2)
    return (v < 0 ? v + 32768 : v - 32767) / 32767
  }
  const bones = []
  for (let i = 0; i < head(11); i++) {
    const at = head(12) + 88 * i, parent = data.readInt16LE(at + 8)
    const pivot = [0, 1, 2].map((n) => float(at + 76, n))
    const moved = first(at + 16, 3, float, [0, 0, 0]), scale = first(at + 56, 3, float, [1, 1, 1])
    const turned = rotation(first(at + 36, 4, short, [0, 0, 0, 1])).map((v, n) => v * scale[n % 3])
    const own = [0, 1, 2].flatMap((n) => [...turned.slice(n * 3, n * 3 + 3), 0])
    turn(own, pivot, 0).forEach((v, n) => { own[n * 4 + 3] = pivot[n] + moved[n] - v })
    bones.push(parent >= 0 ? join(bones[parent], own) : own)
  }
  const list = (n) => skin.readUInt32LE(n * 4)
  const textures = Array.from({ length: head(20) }, (_, i) => [data.readUInt32LE(head(21) + i * 16), file.TXID?.readUInt32LE(i * 4) ?? 0])
  return Array.from({ length: list(9) }, (_, n) => {
    const batch = list(10) + n * 24, part = list(8) + skin.readUInt16LE(batch + 4) * 48
    const material = head(29) + skin.readUInt16LE(batch + 10) * 4
    const [flags, mode] = [data.readUInt16LE(material), data.readUInt16LE(material + 2)]
    const [type, texture] = textures[data.readUInt16LE(head(33) + skin.readUInt16LE(batch + 16) * 2)]
    const start = skin.readUInt16LE(part + 8) + skin.readUInt16LE(part + 2) * 65536, length = skin.readUInt16LE(part + 10)
    const corners = Array.from({ length }, (_, i) => skin.readUInt16LE(list(2) + skin.readUInt16LE(list(4) + (start + i) * 2) * 2))
    const used = [...new Set(corners)].sort((a, b) => a - b), local = new Map(used.map((v, i) => [v, i]))
    const bytes = Buffer.alloc(4 + used.length * 16 + length * 2)
    bytes.writeUInt16LE(used.length, 0)
    bytes.writeUInt16LE(length, 2)
    used.forEach((v, i) => {
      const at = head(16) + v * 48
      const weights = [...data.subarray(at + 12, at + 16)], joints = data.subarray(at + 16, at + 20)
      const pose = weights.some(Boolean) ? still.map((_, k) => weights.reduce((sum, w, j) => sum + w * (bones[joints[j]]?.[k] ?? 0), 0) / 255) : still
      const values = [
        ...turn(pose, [0, 1, 2].map((k) => float(at, k))), ...turn(pose, [0, 1, 2].map((k) => float(at + 20, k)), 0),
        float(at + 32, 0), float(at + 32, 1),
      ]
      values.forEach((value, k) => bytes.writeInt16LE(even(value * 4096), 4 + i * 16 + k * 2))
    })
    corners.forEach((v, i) => bytes.writeUInt16LE(local.get(v), 4 + used.length * 16 + i * 2))
    return { bytes, type, texture, mode: mode + (flags & 1 ? 8 : 0) + (flags & 4 ? 16 : 0) }
  })
}

/** The largest picture of a client texture as RGBA. The new raids only use block compression. */
export function pixelsOf(data) {
  assert.equal(data.toString('latin1', 0, 4), 'BLP2')
  const [encoding, alpha, kind] = data.subarray(8, 11), width = data.readUInt32LE(12), height = data.readUInt32LE(16)
  assert.ok(encoding === 2 && [0, 1, 7].includes(kind), 'Texture format ' + [encoding, alpha, kind])
  const rgba = Buffer.alloc(width * height * 4)
  let at = data.readUInt32LE(20)
  const color = (v) => [(v >> 11 & 31) * 255 / 31, (v >> 5 & 63) * 255 / 63, (v & 31) * 255 / 31]
  const mix = (a, b, n, of) => a.map((v, i) => (v * (of - n) + b[i] * n) / of)
  for (let y = 0; y < height; y += 4)
    for (let x = 0; x < width; x += 4) {
      let opacity = () => 255
      if (kind) {
        const block = data.subarray(at, at += 8)
        if (kind === 1) opacity = (n) => (block[n >> 1] >> (n & 1) * 4 & 15) * 17
        else {
          const [a, b] = block, bits = BigInt(block.readUIntLE(2, 6))
          const steps = a > b ? [a, b, ...[1, 2, 3, 4, 5, 6].map((n) => (a * (7 - n) + b * n) / 7)]
            : [a, b, ...[1, 2, 3, 4].map((n) => (a * (5 - n) + b * n) / 5), 0, 255]
          opacity = (n) => steps[Number(bits >> BigInt(n * 3) & 7n)]
        }
      }
      const one = data.readUInt16LE(at), two = data.readUInt16LE(at + 2), bits = data.readUInt32LE(at + 4)
      at += 8
      const [a, b] = [color(one), color(two)]
      const steps = one > two || kind ? [a, b, mix(a, b, 1, 3), mix(a, b, 2, 3)] : [a, b, mix(a, b, 1, 2), [0, 0, 0]]
      for (let n = 0; n < 16; n++) {
        const step = bits >>> n * 2 & 3, to = ((y + (n >> 2)) * width + x + (n & 3)) * 4
        const clear = !kind && alpha && one <= two && step === 3
        for (const [i, v] of [...steps[step], clear ? 0 : opacity(n)].entries()) rgba[to + i] = Math.round(v)
      }
    }
  return { width, height, rgba }
}

/** What an item puts on the model: the shape it gives the body, textures by body part, and models. */
export function wardrobeOf(rows) {
  const one = (name, key = 'ID') => new Map(rows[name].map((r) => [r[key], r]))
  const many = (name, key) => Map.groupBy(rows[name], (r) => r[key])
  const looks = new Map(rows.ItemModifiedAppearance.filter((r) => r.ItemAppearanceModifierID === '0').map((r) => [r.ItemID, r.ItemAppearanceID]))
  const items = one('Item'), appearances = one('ItemAppearance'), displays = one('ItemDisplayInfo')
  const parts = many('ItemDisplayInfoMaterialRes', 'ItemDisplayInfoID')
  const textures = many('TextureFileData', 'MaterialResourcesID'), models = many('ModelFileData', 'ModelResourcesID')
  const wearer = one('ComponentTextureFileData'), sides = one('ComponentModelFileData')
  // The file for everybody, without a race or a sex. The left shoulder is 0, the right one 1.
  const shared = (files = [], who, side) => {
    const fit = files.filter(({ FileDataID }) => {
      const row = who.get(FileDataID)
      return !row || !(+row.RaceID) && +row.GenderIndex > 1 && [undefined, '-1', String(side)].includes(row.PositionIndex)
    })
    return fit.length === 1 ? +fit[0].FileDataID : undefined
  }
  return (item) => {
    const id = appearances.get(looks.get(String(item)))?.ItemDisplayInfoID ?? '0', display = displays.get(id) ?? {}
    return {
      display: +id, // 0 for a libram, idol or totem
      slot: +items.get(String(item)).InventoryType,
      body: [0, 1, 2, 3, 4, 5].map((n) => display['GeosetGroup_' + n]).join('/'),
      skin: (parts.get(id) ?? []).map((r) => [+r.ComponentSection, shared(textures.get(r.MaterialResourcesID), wearer)]).sort((a, b) => a[0] - b[0]),
      models: [0, 1].filter((n) => +(display['ModelResourcesID_' + n] ?? 0)).map((n) => ({
        model: shared(models.get(display['ModelResourcesID_' + n]), sides, n),
        texture: shared(textures.get(display['ModelMaterialResourcesID_' + n])?.filter((r) => r.UsageType === '0'), new Map()),
      })),
    }
  }
}

// Places in the key of a look: head, shoulders, back, chest, wrists, hands, waist, legs, feet, main
// hand, off hand, ranged weapon. The first list is painted on the body, the second one attached to it.
const painted = [3, 4, 5, 6, 7, 8]
const attached = { 1: 'body', 9: 'hands', 10: 'hands', 11: 'ranged' }

/** Whether one piece can take the place of another: both leave the body as it is and fit everybody. */
export function fits(place, from, to) {
  if (from.display === to.display) return true
  if (from.body !== to.body) return false
  if (painted.includes(place)) return [from, to].every((i) => i.skin.length && i.skin.every(([, texture]) => texture))
  return !!attached[place] && from.models.length === to.models.length && (from.slot === 14) === (to.slot === 14) &&
    [...from.models, ...to.models].every((m) => m.model && m.texture)
}

/**
 * One look with the piece at a place exchanged. areas are the parts of the skin by number, parts gives
 * the surfaces of a model as [surface, texture, flags].
 */
export function exchange(suit, place, from, to, areas, parts) {
  if (from.display === to.display) return suit
  if (painted.includes(place)) {
    const layers = from.skin.filter(([part]) => areas.has(part)).map(([, texture]) => texture)
    const at = suit.skin.findIndex(([texture]) => texture === layers[0])
    assert.deepEqual(suit.skin.slice(at, at + layers.length).map((l) => l[0]), layers, 'Layers of place ' + place)
    const fresh = to.skin.filter(([part]) => areas.has(part)).map(([part, texture]) => [texture, ...areas.get(part)])
    return { ...suit, skin: suit.skin.toSpliced(at, layers.length, ...fresh) }
  }
  const list = attached[place]
  // Each model hangs on its own point, the left shoulder before the right one.
  const worn = suit[list].filter(([, texture, mount]) => mount && from.models.some((m) => m.texture === texture))
  const mounts = [...new Set(worn.map((p) => p[2]))]
  assert.equal(mounts.length, from.models.length, 'Models of place ' + place)
  const at = suit[list].findIndex((p) => p[2] === mounts[0])
  const fresh = to.models.flatMap((m, n) => parts(m).map(([surface, texture, flags]) => [surface, texture, mounts[n], flags]))
  return { ...suit, [list]: suit[list].filter((p) => !mounts.includes(p[2])).toSpliced(at, 0, ...fresh) }
}

/** Draws textures into one sheet of 1024 by 1024 with the codec of the desktop app. */
async function draw(pictures) {
  const browser = await chromium.launch({
    ...(process.env.FL_BROWSER ? { executablePath: process.env.FL_BROWSER } : { channel: 'msedge' }),
    headless: true,
    args: ['--disable-background-networking'],
  })
  try {
    const page = await browser.newPage({ offline: true })
    const { sheet, spots } = await page.evaluate((list) => {
      const canvas = document.createElement('canvas')
      canvas.width = canvas.height = 1024
      const ctx = canvas.getContext('2d'), spots = {}
      let x = 0, y = 0, row = 0
      for (const { id, width, height, data } of list) {
        if (x + width > 1024) { y += row; x = row = 0 }
        if (y + height > 1024) throw Error('More than one sheet')
        ctx.putImageData(new ImageData(Uint8ClampedArray.from(atob(data), (c) => c.charCodeAt(0)), width, height), x, y)
        spots[id] = [x, y, width, height]
        row = Math.max(row, height)
        x += width
      }
      return { sheet: canvas.toDataURL('image/webp', .95).split(',')[1], spots }
    }, pictures.toSorted((a, b) => b.height - a.height || b.width - a.width || a.id - b.id))
    return { sheet: withoutProfile(Buffer.from(sheet, 'base64')), spots }
  } finally {
    await browser.close()
  }
}

async function main(work, online) {
  mkdirSync(work, { recursive: true })
  const index = JSON.parse(readFileSync(root + 'index.json', 'utf8'))
  async function get(name, url) {
    const file = path.join(work, name)
    if (!existsSync(file)) {
      if (!online) throw Error(name + ' is missing. Run again with --fetch')
      const answer = await fetch(url, { headers: { 'User-Agent': 'fitting-add' }, signal: AbortSignal.timeout(120000) })
      if (!answer.ok) throw Error(answer.status + ' ' + url)
      writeFileSync(file, Buffer.from(await answer.arrayBuffer()))
      await pause(1000)
    }
    return readFileSync(file)
  }
  const client = (id) => get(String(id), 'https://wago.tools/api/casc/' + id + '?build=' + index.build)
  const tables = {}
  for (const name of itemTables)
    tables[name] = parseCSV((await get(name + '.csv', 'https://wago.tools/db2/' + name + '/csv?build=' + index.build)).toString('utf8'))
  const wear = wardrobeOf(tables)

  const { sets, horde } = JSON.parse(readFileSync('src/gear/best.json', 'utf8'))
  const lists = sets.flatMap((s) => [s.items, s.prep]).filter(Boolean)
  const wanted = new Set(lists.flatMap((ids) => [outfitKey(ids), outfitKey(ids.map((id) => horde[id] ?? id))]))
  const ids = (key) => key.split('-').map(Number)
  const fresh = [...wanted].filter((key) => !index.wardrobe[key])
  if (!fresh.length) return console.log('The fitting room has every look')

  // The areas of the skin differ by body. The looks of the pack name them.
  const areas = {}
  for (const [key, bodies] of Object.entries(index.wardrobe))
    for (const [body, { skin }] of Object.entries(bodies))
      for (const [part, texture] of painted.flatMap((place) => ids(key)[place] ? wear(ids(key)[place]).skin : [])) {
        const layer = texture && skin.find((l) => l[0] === texture)
        if (layer) (areas[body] ??= new Map()).set(part, layer.slice(1))
      }

  const surfaces = [], chunks = Object.keys(index.files).filter((f) => f.endsWith('.mesh')).sort()
  const ends = chunks.map((f) => { readSurfaces(readFileSync(root + f), surfaces); return surfaces.length })
  const number = new Map(surfaces.map((data, i) => [data.toString('base64'), i]))
  const shown = new Map(), pieces = new Map()
  async function load({ model, texture }) {
    const name = model + '/' + texture
    if (pieces.has(name)) return
    const file = await client(model)
    pieces.set(name, surfacesOf(file, await client(skinOf(file))).map(({ bytes, type, texture: own, mode }) => {
      assert.ok(type === 2 || type === 0 && own, 'Texture of type ' + type)
      const id = bytes.toString('base64'), paint = type ? texture : own
      if (!number.has(id)) number.set(id, surfaces.push(bytes) - 1)
      shown.set(paint, (shown.get(paint) ?? true) && !(mode & 7)) // opaque wherever it is used
      return [number.get(id), paint, mode]
    }))
  }
  for (const key of fresh) {
    const want = ids(key)
    const changed = (other) => want.flatMap((id, place) => id === ids(other)[place] ? [] : place)
    const near = Object.keys(index.wardrobe)
      .filter((k) => changed(k).every((place) => want[place] && ids(k)[place] && fits(place, wear(ids(k)[place]), wear(want[place]))))
      .sort((a, b) => changed(a).length - changed(b).length)[0]
    assert.ok(near, key + ' needs the whole bake of scripts/fitting.py')
    for (const place of changed(near)) if (attached[place]) for (const m of wear(want[place]).models) await load(m)
    index.wardrobe[key] = Object.fromEntries(Object.entries(index.wardrobe[near]).map(([body, suit]) => [
      body, changed(near).reduce((s, place) => exchange(s, place, wear(ids(near)[place]), wear(want[place]), areas[body],
        (m) => pieces.get(m.model + '/' + m.texture)), suit),
    ]))
    console.log(key, 'from', near)
  }

  // Leave out what no list wears any more.
  const dropped = new Set(Object.keys(index.displays))
  for (const key of Object.keys(index.wardrobe)) if (!wanted.has(key)) delete index.wardrobe[key]
  for (const key of wanted) for (const id of ids(key)) if (id) { index.displays[id] ??= wear(id).display; dropped.delete(String(id)) }
  const gone = [...dropped].flatMap((id) => wear(id).models.map((m) => m.model))
  for (const id of dropped) delete index.displays[id]
  const kept = Object.keys(index.displays).filter((id) => index.displays[id]).flatMap((id) => wear(id).models.map((m) => m.model))
  index.models = [...new Set([...index.models, ...kept.filter(Boolean)])].filter((m) => !gone.includes(m) || kept.includes(m)).sort((a, b) => a - b)

  // A free number goes to a new surface, then to the last one: art/motion knows the body by numbers.
  const suits = Object.values(index.wardrobe).flatMap((bodies) => Object.values(bodies))
  const worn = suits.flatMap(({ body, hands, ranged }) => [...body, ...hands, ...ranged])
  const used = new Set(worn.map((p) => p[0])), moved = new Map(), old = ends.at(-1)
  const free = surfaces.keys().filter((i) => !used.has(i)).toArray()
  while (surfaces.length && free.length) {
    const last = surfaces.length - 1
    if (free.at(-1) === last) free.pop()
    else {
      moved.set(last, free[0])
      surfaces[free.shift()] = surfaces[last]
    }
    surfaces.pop()
  }
  const place = (i) => moved.get(i) ?? i
  for (const piece of new Set(worn)) piece[0] = place(piece[0])
  const motion = JSON.parse(readFileSync('art/motion/index.json', 'utf8'))
  if ([...moved.keys()].some((i) => i < old)) {
    for (const rig of Object.values(motion)) rig.shapes = Object.fromEntries(Object.entries(rig.shapes).map(([i, at]) => [place(+i), at]))
    writeFileSync('art/motion/index.json', JSON.stringify(motion) + '\n')
  }

  const save = (name, data) => {
    assert.ok(data.length <= 2 * 1024 * 1024, name + ' is too large')
    index.files[name] = createHash('sha256').update(data).digest('hex')
    writeFileSync(root + name, data)
  }
  ends[ends.length - 1] = surfaces.length
  chunks.forEach((name, i) => save(name, Buffer.concat(surfaces.slice(ends[i - 1] ?? 0, ends[i]))))

  const paints = new Set([...suits.flatMap((s) => s.skin.map((l) => l[0])), ...worn.map((p) => p[1])])
  for (const id of Object.keys(index.tiles)) if (!paints.has(+id)) delete index.tiles[id]
  const pictures = []
  for (const id of paints) if (id && !index.tiles[id]) {
    const { width, height, rgba } = pixelsOf(await client(id))
    // Nothing shines through an opaque surface. A canvas would lose the colors below a clear spot.
    if (shown.get(id)) for (let i = 3; i < rgba.length; i += 4) rgba[i] = 255
    pictures.push({ id, width, height, data: rgba.toString('base64') })
  }
  if (pictures.length) {
    const { sheet, spots } = await draw(pictures)
    const n = Object.keys(index.files).filter((f) => f.endsWith('.webp')).length
    save('plate-' + String(n).padStart(2, '0') + '.webp', sheet)
    for (const [id, spot] of Object.entries(spots)) index.tiles[id] = [n, ...spot]
  }
  writeFileSync(root + 'index.json', JSON.stringify(index) + '\n')
  readFitting()
  console.log(fresh.length, 'new looks,', pictures.length, 'new textures,', surfaces.length, 'surfaces')
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  if (!process.argv[2]) throw Error('Pass a directory for the client files')
  await main(process.argv[2], process.argv.includes('--fetch'))
}
