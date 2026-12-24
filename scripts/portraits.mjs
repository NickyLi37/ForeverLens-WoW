import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readdirSync, readFileSync } from 'node:fs'
import { inflateSync } from 'node:zlib'
import { checkImage } from './artwork.mjs'

export const portraitFile = /^art\/portraits\/scene-\d{2}\.portrait$/

// Independently compressed records. Decoding a given enemy needs only its
// own surfaces, standby clip and textures, even in an exported HTML report.
export function readPortraits(staged) {
  const dir = 'art/portraits/'
  const get = (file) => staged ? staged.get(file) : readFileSync(file)
  const index = JSON.parse(get(dir + 'index.json').toString())
  const units = JSON.parse(get('src/gear/units.json').toString())
  const { files, scenes, mounts, rigs, tiles, count } = index
  const names = staged ? [...staged.keys()].filter((p) => p.startsWith(dir)).map((p) => p.slice(dir.length)) : readdirSync(dir)
  assert.deepEqual(names.sort(), [...Object.keys(files), 'index.json'].sort(), 'Portrait inventory')
  const records = []
  for (const [file, hash] of Object.entries(files)) {
    assert.ok(portraitFile.test(dir + file))
    const data = get(dir + file)
    assert.equal(createHash('sha256').update(data).digest('hex'), hash, file)
    for (let at = 0; at < data.length;) {
      const end = at + 4 + data.readUInt32LE(at)
      assert.ok(end > at + 4 && end <= data.length)
      records.push(data.subarray(at + 4, end))
      at = end
    }
  }
  assert.equal(records.length, count + Object.keys(rigs).length + tiles.length)
  const expand = (n) => inflateSync(records[n], { maxOutputLength: 2 ** 21 })
  const vertices = []
  const rows = []
  for (let i = 0; i < count; i++) {
    const data = expand(i)
    const v = data.readUInt16LE(0), t = data.readUInt16LE(2)
    assert.ok(v >= 3 && t > 0 && !(t % 3) && data.length === 4 + v * 16 + t * 2)
    for (let j = 4 + v * 16; j < data.length; j += 2) assert.ok(data.readUInt16LE(j) < v)
    vertices.push(v)
    rows.push(['s' + i, records[i]])
  }
  let n = count
  for (const [id, { shapes, joints, clips }] of Object.entries(rigs)) {
    const data = expand(n)
    let cursor = 0
    for (const [shape, start] of Object.entries(shapes).sort((a, b) => a[1] - b[1])) {
      assert.equal(cursor, start)
      cursor += vertices[shape] * 8
      for (let i = start; i < cursor; i += 8)
        for (let j = 0; j < 4; j++) assert.ok(data[i + j] <= joints)
    }
    const [ms, frames, scale, at] = clips[0]
    assert.ok(ms > 0 && frames >= 1 && frames <= 90 && scale > 0 && joints > 0 && joints < 256)
    assert.equal(cursor, at)
    assert.equal(cursor + frames * joints * 24, data.length)
    rows.push(['r' + id, records[n++]])
  }
  for (const id of tiles) {
    checkImage('art/portraits/tile-' + id + '.webp', records[n])
    rows.push(['t' + id, records[n++]])
  }
  for (const { model, parts, view, facing } of Object.values(scenes)) {
    assert.ok(rigs[model] && parts.length && view.length === 4 && view.every(Number.isFinite) && view[3] > 0)
    if (facing !== undefined) assert.ok(Number.isFinite(facing) && Math.abs(facing) <= Math.PI)
    for (const [shape, tex, mount, flags] of parts) {
      assert.ok(vertices[shape] && tiles.includes(tex) && flags >= 0 && flags < 32)
      if (mount) {
        const a = mounts[mount - 1]
        assert.ok(a && a.length === 13 && a.every(Number.isFinite) && a[0] > 0 && a[0] <= rigs[model].joints)
      } else assert.ok(Object.hasOwn(rigs[model].shapes, shape))
    }
  }
  for (const npc of [...Object.values(units.encounters), ...Object.keys(units.aliases)]) {
    const display = units.units[npc]?.[0]
    if (display && !units.still.includes(display)) assert.ok(scenes[display], 'Missing portrait for ' + npc)
  }
  return { rows, table: { scenes, mounts, rigs } }
}

export function portraitMarkup() {
  const { rows, table } = readPortraits()
  const tag = (key, data) => '<script type="text/plain" id="portrait/' + key + '">' + data + '</script>'
  return [tag('index', JSON.stringify(table).replaceAll('<', '\\u003c')),
    ...rows.map(([key, bytes]) => tag(key, bytes.toString('base64')))].join('')
}
