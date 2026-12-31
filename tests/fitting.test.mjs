import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { inflateSync } from 'node:zlib'
import { animate } from '../src/motion.ts'
import { readFitting } from '../scripts/fitting.mjs'
import { exchange, fits, pixelsOf } from '../scripts/fitting-add.mjs'
import { defaultModel, framing, initialView, models, outfitKey, pose } from '../src/fitting.ts'

const { surfaces, plates, index, motion } = readFitting()
const best = JSON.parse(readFileSync('src/gear/best.json'))
const presets = models.flatMap(([id]) => [id, id + 1])

test('BiS outfits match both factions, pre-raid swaps and all 18 display models', () => {
  assert.equal(presets.length, 18)
  assert.equal(best.sets.length, 28)
  assert.equal(Object.values(index.displays).filter(Boolean).length, 193)
  assert.equal(Object.values(index.displays).filter((x) => !x).length, 9)
  for (const [n, , , w, h] of Object.values(index.tiles)) {
    assert.ok(plates[n])
    assert.equal(w & (w - 1), 0)
    assert.equal(h & (h - 1), 0)
  }
  const keys = new Set()
  for (const set of best.sets) {
    for (const ids of [set.items, set.prep].filter(Boolean)) {
      for (const side of [false, true]) {
        const key = outfitKey(ids.map((id) => side ? best.horde[id] ?? id : id))
        keys.add(key)
        const choices = index.wardrobe[key]
        assert.deepEqual(Object.keys(choices).map(Number), presets, set.id)
        const gear = choices[defaultModel(set.id, side)]
        const mounts = (parts) => new Set(parts.map((p) => p[2])).size
        // Skyhowl Spaulder has only ModelResourcesID_0 in display 744535.
        // Do not mirror the second mesh from the shared hunter resource.
        if (ids[2] === 278959) assert.equal(index.displays[ids[2]], 744535)
        assert.equal(mounts(gear.body), ids[2] === 278959 ? 3 : 4, 'Body, helm, shoulders ' + set.id)
        assert.equal(mounts(gear.hands), ids[15] ? 2 : 1, set.id)
        assert.equal(mounts(gear.ranged), index.displays[ids[16]] ? 1 : 0, set.id)
      }
    }
  }
  assert.equal(keys.size, 32)
  const warlock = best.sets.find((s) => s.id === 'warlock/affliction')
  assert.equal(index.displays[warlock.items[0]], 741492)
  assert.equal(index.displays[warlock.items[14]], 743926)
  const same = warlock.items.slice()
  same[1] = same[11] = 0
  assert.equal(outfitKey(same), outfitKey(warlock.items))
})

test('Every pose stays inside the viewport at normal zoom, including shields and side-on staves', () => {
  const cache = new Map()
  function piece([id, , mount]) {
    const key = id + '-' + mount
    if (!cache.has(key)) {
      const part = pose(Uint8Array.from(surfaces[id]).buffer, index.mounts[mount])
      assert.ok(part.vertices.every(Number.isFinite))
      cache.set(key, part)
    }
    return cache.get(key)
  }
  let count = 0
  for (const options of Object.values(index.wardrobe)) {
    for (const { body, hands, ranged } of Object.values(options)) {
      for (const weapon of [hands, ranged]) {
        if (!weapon.length) continue
        const parts = body.concat(weapon).map(piece)
        for (const [width, height, yaw, pitch] of [
          [302, 278, -.39, .065], [230, 300, Math.PI / 2, 0], [640, 440, Math.PI, .48],
          [144, 197, Math.PI * 1.5, -.48],
        ]) {
          const { axis: a, scale, x, y } = framing({ parts }, { ...initialView(), yaw, pitch }, width, height)
          let minX = width, maxX = 0, minY = height, maxY = 0
          for (const { vertices: v } of parts) {
            for (let i = 0; i < v.length; i += 8) {
              const px = x + scale * (a[0] * v[i] + a[3] * v[i + 1])
              const py = y - scale * (a[1] * v[i] + a[4] * v[i + 1] + a[7] * v[i + 2])
              minX = Math.min(minX, px)
              maxX = Math.max(maxX, px)
              minY = Math.min(minY, py)
              maxY = Math.max(maxY, py)
            }
          }
          assert.ok(minX > 0 && maxX < width && minY > 0 && maxY < height)
          assert.ok(maxX - minX > .9 * width || maxY - minY > .9 * height)
        }
        count++
      }
    }
  }
  assert.equal(count, (32 + 21) * 18) // 11 combinations have a relic instead of a ranged weapon
})

test('Each body animates in both stances and returns to its original shape without drift', () => {
  const outfit = Object.values(index.wardrobe)[0]
  for (const { id, meta, zipped } of motion) {
    const pieces = outfit[id]
    const parts = [...pieces.body, ...pieces.hands, ...pieces.ranged].map(([shape, , mount]) => ({
      shape, mount, ...pose(Uint8Array.from(surfaces[shape]).buffer, index.mounts[mount]),
    }))
    const move = animate(parts, meta, Uint8Array.from(inflateSync(zipped)).buffer)
    const snapshot = () => Buffer.concat(parts.map(({ vertices }) => Buffer.from(new Uint8Array(vertices.buffer))))
    move(0, 0)
    const initial = snapshot()
    for (const [code, [ms]] of Object.entries(meta.clips)) {
      move(0, Number(code))
      const start = snapshot()
      if (+code) assert.ok(!initial.equals(start), 'Distinct stance ' + id + '/' + code)
      move(ms * .32, Number(code))
      assert.ok(!start.equals(snapshot()), 'Moving ' + id + '/' + code)
      for (const { vertices } of parts) assert.ok(vertices.every(Number.isFinite))
      move(ms, Number(code))
      assert.ok(start.equals(snapshot()), 'Loop ' + id + '/' + code)
    }
    move(0, 0)
    assert.ok(initial.equals(snapshot()))
  }
})

test('A changed list exchanges armor, shoulders and weapons and leaves the rest of a look alone', () => {
  const plain = { display: 1, slot: 5, body: '0/0', skin: [[3, 31], [4, 41]], models: [] }
  const chest = { ...plain, display: 2, skin: [[0, 2], [3, 32]] }
  const sword = { display: 3, slot: 13, body: '0/0', skin: [], models: [{ model: 7, texture: 70 }] }
  const suit = {
    skin: [[9, 0, 0, 8, 8], [31, 0, 1, 2, 2], [41, 0, 3, 2, 2], [51, 0, 5, 2, 2]],
    body: [[0, 0, 0, 0], [1, 61, 2, 0], [2, 60, 3, 0], [3, 60, 4, 0]],
    hands: [[4, 80, 5, 0], [5, 70, 6, 1]],
    ranged: [],
  }
  const areas = new Map([[0, [4, 4, 2, 2]], [3, [0, 1, 2, 2]], [4, [0, 3, 2, 2]]])
  const before = JSON.stringify(suit)
  assert.ok(fits(3, plain, chest))
  assert.deepEqual(exchange(suit, 3, plain, chest, areas).skin, [[9, 0, 0, 8, 8], [2, 4, 4, 2, 2], [32, 0, 1, 2, 2], [51, 0, 5, 2, 2]])
  // Each shoulder keeps its own point. The helm between body and shoulders stays.
  const pair = (display, texture) => ({ ...sword, display, slot: 3, models: [{ model: 1, texture }, { model: 2, texture }] })
  const parts = ({ model, texture }) => [[model + 100, texture, 0], [model + 200, texture, 2]]
  const { body, hands } = exchange(suit, 1, pair(4, 60), pair(5, 65), areas, parts)
  assert.deepEqual(body, [[0, 0, 0, 0], [1, 61, 2, 0], [101, 65, 3, 0], [201, 65, 3, 2], [102, 65, 4, 0], [202, 65, 4, 2]])
  assert.equal(hands, suit.hands)
  const axe = { ...sword, display: 6, models: [{ model: 8, texture: 75 }] }
  assert.deepEqual(exchange(suit, 10, sword, axe, areas, parts).hands, [[4, 80, 5, 0], [108, 75, 6, 0], [208, 75, 6, 2]])
  assert.equal(JSON.stringify(suit), before)
  // A sleeve, a shield for a sword and a piece with one file for each race need the whole bake.
  assert.ok(!fits(3, plain, { ...chest, body: '1/0' }))
  assert.ok(!fits(10, sword, { ...axe, slot: 14 }))
  assert.ok(!fits(3, plain, { ...chest, skin: [[3, undefined]] }))
  assert.ok(!fits(0, sword, axe) && fits(0, sword, sword))
})

test('Client textures are unpacked with their opacity', () => {
  const file = (kind, block) => {
    const data = Buffer.alloc(148 + block.length)
    data.write('BLP2')
    data.set([2, kind ? 8 : 0, kind], 8)
    data.writeUInt32LE(4, 12)
    data.writeUInt32LE(4, 16)
    data.writeUInt32LE(148, 20)
    data.set(block, 148)
    return data
  }
  // Red and blue, then the two shades between them. One row of the block for each.
  const paint = [0x00, 0xf8, 0x1f, 0x00, 0x00, 0x55, 0xaa, 0xff]
  const row = ({ rgba }, y) => [...rgba.subarray(y * 16, y * 16 + 4)]
  const plain = pixelsOf(file(0, paint))
  assert.deepEqual([0, 1, 2, 3].map((y) => row(plain, y)), [[255, 0, 0, 255], [0, 0, 255, 255], [170, 0, 85, 255], [85, 0, 170, 255]])
  // The first pixel uses the second opacity, all others the first.
  const soft = pixelsOf(file(7, [200, 60, 1, 0, 0, 0, 0, 0, ...paint]))
  assert.deepEqual([...soft.rgba.subarray(0, 8)], [255, 0, 0, 60, 255, 0, 0, 200])
  assert.throws(() => pixelsOf(file(8, paint)), /Texture format/)
})
