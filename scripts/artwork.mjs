// Read only blobs supplied by preflight. A missing file in Git must fail even
// when an untracked copy is available on the maintainer's computer.
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFileSync, readdirSync } from 'node:fs'

// Image data can be shared by several entries. Check each expected path,
// not the number of unique strings left in the minified bundle.
export function verifyEmbeddedArt(html) {
  const encoded = new Set(
    Array.from(
      html.matchAll(/data:image\/(?:png|jpeg|webp);base64,([a-zA-Z0-9+/=]+)/g),
      (m) => m[1],
    ),
  )
  const paths = readdirSync('art', { recursive: true })
    .map((p) => p.replaceAll('\\', '/'))
    .filter((p) => /^(?:banners|boss|spell|maps|raids|specs|heroes|class)\/.+\.(?:jpg|png|webp)$/.test(p))
  assert.equal(paths.length, 4139, 'Incomplete set of runtime pictures or floor maps')
  for (const file of paths) {
    assert.ok(
      encoded.has(readFileSync('art/' + file).toString('base64')),
      'Missing in HTML: ' + file,
    )
  }
}

export const artFile =
  /^art\/(?:boss\/\d+\.webp|(?:class|boss|zones|raids)\/\d+(?:-upper)?\.(?:jpg|png)|heroes\/[a-z]+\.png|specs\/[a-z]+-[a-z-]+\.jpg|spell\/[a-z0-9_-]+\.(?:webp|jpg|png)|(?:banners(?:\/wide)?|maps)\/\d+(?:-upper|-en)?\.webp|raid-faces\.tga)$/

/** The picture of a design board. It is no game asset and has no place in the manifest. */
export const boardFile = /^design\/shots\/[a-z]\d-[a-z-]+\.webp$/

export function checkImage(name, data) {
  assert.ok(
    artFile.test(name) || boardFile.test(name) ||
      /^art\/(?:fitting\/plate-\d{2}|portraits\/tile-\d+)\.webp$/.test(name),
    name,
  )
  if (name.endsWith('.tga')) {
    assert.equal(data.length, 18 + 512 * 256 * 4, name)
    assert.equal(data.subarray(0, 18).toString('hex'), '000002000000000000000000000200012028', name)
  } else if (name.endsWith('.webp')) {
    assert.equal(data.toString('ascii', 0, 4), 'RIFF', name)
    assert.equal(data.toString('ascii', 8, 12), 'WEBP', name)
    assert.equal(data.readUInt32LE(4) + 8, data.length, name)
    let i = 12,
      payload = false
    while (i < data.length) {
      const type = data.toString('ascii', i, i + 4)
      assert.ok(
        ['VP8 ', 'VP8L', 'VP8X', 'ALPH'].includes(type),
        'Unexpected WebP metadata in ' + name,
      )
      if (type === 'VP8 ' || type === 'VP8L') payload = true
      const size = data.readUInt32LE(i + 4)
      i += 8 + size + (size % 2)
    }
    assert.ok(payload && i === data.length, name)
  } else if (name.endsWith('.jpg')) {
    assert.equal(data.readUInt16BE(0), 0xffd8, name)
    assert.equal(data.readUInt16BE(data.length - 2), 0xffd9, name)
    let at = 2
    while (data.readUInt16BE(at) !== 0xffda) {
      const mark = data.readUInt16BE(at)
      const length = data.readUInt16BE(at + 2)
      assert.ok(length >= 2 && at + length + 2 < data.length, name)
      const body = data.subarray(at + 4, at + 2 + length)
      if (mark === 0xffe0) assert.equal(body.toString('ascii', 0, 5), 'JFIF\0', name)
      else if (mark === 0xffe2) assert.equal(body.toString('ascii', 0, 12), 'ICC_PROFILE\0', name)
      else if (mark === 0xffee) assert.equal(body.toString('ascii', 0, 5), 'Adobe', name)
      else if (mark === 0xfffe) assert.match(body.toString('ascii'), /^Lavc[\d.]+\0?$/, name)
      else
        assert.ok(
          [0xffc0, 0xffc2, 0xffc4, 0xffdb].includes(mark),
          'Unexpected JPEG metadata in ' + name,
        )
      at += 2 + length
    }
  } else {
    assert.equal(data.subarray(0, 8).toString('hex'), '89504e470d0a1a0a', name)
    assert.equal(data.toString('ascii', 12, 16), 'IHDR', name)
    let i = 8,
      last = ''
    while (i < data.length) {
      last = data.toString('ascii', i + 4, i + 8)
      // The nine original Blizzard class PNGs have the same one-byte
      // upright orientation chunk. No free-form metadata is accepted.
      if (last === 'orNT' && name.startsWith('art/heroes/')) {
        assert.equal(data.subarray(i, i + 13).toString('hex'), '000000016f724e5401cfa2779a')
      } else assert.ok(
        ['IHDR', 'IDAT', 'IEND', 'sRGB', 'gAMA', 'pHYs'].includes(last),
        'Unexpected PNG metadata in ' + name,
      )
      i += data.readUInt32BE(i) + 12
    }
    assert.equal(last, 'IEND', name)
    assert.equal(i, data.length, name)
  }
  return createHash('sha256').update(data).digest('hex')
}

export function checkLibrary(files) {
  const read = (path) => {
    assert.ok(files.has(path), 'Missing art index ' + path)
    return JSON.parse(files.get(path))
  }
  const { urls, spells, textures, portraits } = read('art/manifest.json')
  const scenes = read('art/banners/index.json')
  const expansions = read('art/banners/prompts.json')
  assert.deepEqual(
    Object.keys(expansions).sort(),
    Object.keys(scenes)
      .filter((id) => scenes[id].width <= 1024)
      .sort(),
    'Wide banner source records do not match the image set',
  )
  const maps = read('art/maps/sources.json').files
  const remaining = new Set([...files.keys()].filter((f) => artFile.test(f)))
  const manifest = read('art/checksums.json')
  assert.deepEqual([...remaining].sort(), Object.keys(manifest).sort(), 'Media inventory differs')
  for (const path of remaining) assert.equal(files.get(path), manifest[path], 'Image digest ' + path)
  const count = remaining.size
  function take(name) {
    assert.ok(remaining.delete(name), 'Missing or duplicate game asset ' + name)
  }
  for (const [key, value] of Object.entries(urls)) {
    assert.match(key, /^(?:boss|zones|class|specs|heroes|spell)\/[a-z0-9_-]+$/)
    assert.doesNotMatch(key, /^spell\/(?:temp|inv_misc_questionmark|placeholder)$/i)
    if (key.startsWith('specs/')) {
      assert.equal(value, 'https://wow.zamimg.com/images/tools/dragonflight-talent-calc/blizzard/talentbg-' + key.slice(6) + '.jpg')
    }
    const url = new URL(value)
    if (key.startsWith('heroes/')) {
      assert.match(value, /^https:\/\/blz-contentstack-images\.akamaized\.net\/v3\/assets\/blt[a-f0-9]+\/blt[a-f0-9]+\/[a-f0-9]+\/[A-Za-z0-9_-]+\.png$/)
      take('art/' + key + '.png')
      continue
    }
    if (portraits[key]) {
      assert.match(key, /^boss\/\d+$/)
      const portrait = portraits[key]
      const { build, display, model, attachments = [] } = portrait
      assert.equal(build, '1.60.1.71542')
      if (model !== undefined) {
        assert.equal(value, 'https://wago.tools/api/casc/' + model + '?build=' + build)
        assert.ok(Array.isArray(portrait.textures) && portrait.textures.length && Array.isArray(attachments))
        for (const file of [model, ...portrait.textures, ...attachments]) {
          assert.ok(Number.isSafeInteger(file) && file > 0, key)
        }
      } else {
        assert.equal(value, 'https://wuxianwow.com/data/bosses/' + key.slice(5) + '.webp')
      }
      assert.ok(!textures[key] && Object.keys(display).length)
      for (const [id, refs] of Object.entries(display)) {
        assert.match(id, /^[1-9]\d*$/)
        assert.ok(refs.length && refs.every((v) => Number.isSafeInteger(v) && v > 0))
      }
      take('art/' + key + '.webp')
      continue
    }
    assert.ok(
      ['https://assets.rpglogs.com', 'https://wow.zamimg.com', 'https://wago.tools'].includes(
        url.origin,
      ) &&
        !url.username &&
        !url.password &&
        !url.hash &&
        /^(?:|\?v=\d+|\?build=[\d.]+)$/.test(url.search),
      'Check static asset source for ' + key,
    )
    const base = 'art/' + key
    take(base + (textures[key] ? '.webp' : files.has(base + '.png') ? '.png' : '.jpg'))
  }
  for (const icon of Object.values(spells)) assert.ok(Object.hasOwn(urls, 'spell/' + icon), icon)
  for (const key of [...Object.keys(textures), ...Object.keys(portraits)]) assert.ok(Object.hasOwn(urls, key), key)
  for (const [id, scene] of Object.entries(scenes)) {
    assert.ok(Object.hasOwn(urls, 'zones/' + id))
    take('art/banners/' + id + '.webp')
    if (scene.width <= 1024) take('art/banners/wide/' + id + '.webp')
  }
  for (const { file, sha256 } of maps) {
    const path = 'art/maps/' + file
    take(path)
    assert.equal(files.get(path), sha256, 'Floor digest ' + file)
  }
  for (const id of [3052, 2981, 249]) take('art/raids/' + id + '.jpg')
  take('art/raid-faces.tga')
  assert.equal(remaining.size, 0, 'Unreferenced artwork ' + [...remaining].slice(0, 3).join(', '))
  assert.equal(count, 4172, 'Unexpected media count')
  return count
}
