// Check every offset against the geometry read from the same tree.
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readdirSync, readFileSync } from 'node:fs'
import { inflateSync } from 'node:zlib'

export const motionFile = /^art\/motion\/body-\d{1,3}\.rig$/
export function readMotion({ index: library, surfaces }, staged) {
  const root = 'art/motion/'
  const get = (name) => staged ? staged.get(root + name) : readFileSync(root + name)
  const meta = JSON.parse(get('index.json').toString())
  const ids = Object.keys(Object.values(library.wardrobe)[0])
  const files = staged ? [...staged.keys()].filter((p) => p.startsWith(root)).map((p) => p.slice(root.length)) : readdirSync(root)
  assert.deepEqual(Object.keys(meta), ids)
  assert.deepEqual(files.sort(), ['index.json', ...ids.map((id) => 'body-' + id + '.rig')].sort())
  return ids.map((id) => {
    const { joints, clips, mounts, shapes, sha256 } = meta[id]
    const zipped = get('body-' + id + '.rig')
    assert.equal(createHash('sha256').update(zipped).digest('hex'), sha256)
    const data = inflateSync(zipped, { maxOutputLength: 2 ** 21 })
    assert.ok(joints > 0 && joints < 256 && Number.isInteger(joints))
    const used = new Set(), attached = new Set()
    for (const suit of Object.values(library.wardrobe)) {
      const options = suit[id]
      for (const [surface, , slot] of [...options.body, ...options.hands, ...options.ranged]) {
        if (slot) attached.add(slot)
        else used.add(surface)
      }
    }
    assert.deepEqual(new Set(Object.keys(shapes).map(Number)), used)
    for (const mount of attached) assert.ok(mounts[mount] > 0 && mounts[mount] <= joints)
    let offset = 0
    for (const [s, start] of Object.entries(shapes).sort((a, b) => a[1] - b[1])) {
      assert.equal(start, offset)
      offset += surfaces[s].readUInt16LE(0) * 8
      for (let p = start; p < offset; p += 8) {
        for (let j = 0; j < 4; j++) assert.ok(data[p + j] <= joints)
      }
    }
    assert.deepEqual(Object.keys(clips).map(Number), [0, 26, 27, 28, 29, 48])
    for (const [ms, frames, scale, start] of Object.values(clips)) {
      assert.equal(start, offset)
      assert.ok(ms > 0 && ms < 30000 && frames >= 8 && frames <= 90 && scale > 0)
      offset += frames * joints * 24
      const bytes = joints * 24
      assert.ok(!data.subarray(start, start + bytes).equals(data.subarray(start + bytes, start + 2 * bytes)), 'Frozen pose ' + id)
    }
    assert.equal(offset, data.length)
    return { id, meta: meta[id], zipped }
  })
}
