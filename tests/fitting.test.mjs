import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { inflateSync } from 'node:zlib'
import { animate } from '../src/motion.ts'
import { readFitting } from '../scripts/fitting.mjs'
import { defaultModel, framing, initialView, models, outfitKey, pose } from '../src/fitting.ts'

const { surfaces, plates, index, motion } = readFitting()
const best = JSON.parse(readFileSync('src/gear/best.json'))
const presets = models.flatMap(([id]) => [id, id + 1])

test('BiS outfits match both factions, pre-raid swaps and all 18 display models', () => {
  assert.equal(presets.length, 18)
  assert.equal(best.sets.length, 28)
  assert.equal(Object.values(index.displays).filter(Boolean).length, 191)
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
