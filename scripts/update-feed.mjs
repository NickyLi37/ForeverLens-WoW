// The tag job cannot sign updates. Keep its artifact untouched and stage the
// exact files for a GitHub release in a new directory on the release machine.
import assert from 'node:assert/strict'
import { createHash, sign } from 'node:crypto'
import { constants, copyFileSync, createReadStream, existsSync, lstatSync, mkdtempSync, readFileSync,
  readdirSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import pkg from '../package.json' with { type: 'json' }
import { allowedURL, feed, installerName, installerURL, manifestName, signedBytes, tagOf, verifyManifest }
  from '../desktop/update-manifest.cjs'

const { version, addonVersion } = pkg
const setup = installerName(version)
const build = 'BUILD-INFO.json'
const sums = 'SHA256SUMS'
const probe = 'ForeverLens-Probe-' + addonVersion + '.zip'
const combined = ['ForeverLens-Addon-' + addonVersion + '.zip', 'ForeverLens-Offline-' + version + '.zip']
const desktop = [build, setup, 'ForeverLens-Source-' + version + '.zip']

async function digest(stream, size) {
  const hash = createHash('sha256')
  let bytes = 0
  for await (const chunk of stream) {
    bytes += chunk.length
    assert.ok(bytes <= size, 'Unexpected extra release bytes')
    hash.update(chunk)
  }
  assert.equal(bytes, size, 'Incomplete release file')
  return hash.digest('hex')
}

// The list of files comes from the checkout, never from a path in the checksum file.
async function inspect(folder, { tree, desktopOnly, publicKey }, published) {
  assert.ok(lstatSync(folder).isDirectory())
  const files = readdirSync(folder, { withFileTypes: true })
  assert.ok(files.every((f) => f.isFile()), 'Release files must be regular files')
  const names = files.map((f) => f.name)
  const at = (name) => join(folder, name)
  const size = (name) => lstatSync(at(name)).size
  const small = (name, max = 4096) => {
    assert.ok(size(name) <= max, 'Oversized ' + name)
    return readFileSync(at(name), 'utf8')
  }
  const info = JSON.parse(small(build))
  assert.equal(info.product, 'ForeverLens')
  assert.equal(info.platform, 'windows-x64')
  assert.equal(info.profile, 'full')
  assert.equal(info.distribution, 'public-full-art')
  assert.equal(info.version, version)
  assert.equal(info.addonVersion, addonVersion)
  assert.equal(typeof info.desktopOnly, 'boolean')
  assert.match(tree, /^[a-f0-9]{40}$/)
  assert.equal(info.sourceGitTree, tree, 'Use the exact reviewed release commit')
  const selected = [...desktop]
  if (!info.desktopOnly && !(published && desktopOnly)) selected.push(...combined)
  if (published) selected.push(manifestName)
  else if (names.includes(probe)) selected.push(probe)
  assert.deepEqual(names.sort(), [...selected, sums].sort(), 'Unexpected or missing release files')
  const hashes = new Map()
  for (const name of selected.sort()) {
    const length = size(name)
    assert.ok(length > 0, 'Empty file ' + name)
    hashes.set(name, await digest(createReadStream(at(name)), length))
  }
  const expected = [...hashes].map(([name, sha]) => sha + '  ' + name)
  assert.deepEqual(small(sums).trimEnd().split(/\r?\n/).sort(), expected.sort(), 'Check the release hashes')
  const fields = { product: info.product, platform: info.platform, version, size: size(setup), sha256: hashes.get(setup) }
  if (published) {
    const manifest = verifyManifest(JSON.parse(small(manifestName)), publicKey)
    assert.deepEqual({ ...fields, signature: manifest.signature }, manifest, 'Manifest does not describe this installer')
  }
  return { fields, hashes }
}

export async function prepareFeed(source, output, options, loadKey) {
  const { fields, hashes } = await inspect(source, options, false)
  const target = resolve(output)
  assert.ok(!existsSync(target), 'Choose a fresh output directory')
  const manifest = { ...fields, signature: sign(null, signedBytes(fields), loadKey()).toString('base64') }
  verifyManifest(manifest, options.publicKey)
  const bytes = JSON.stringify(manifest, null, 2) + '\n'
  hashes.delete(probe)
  if (options.desktopOnly) for (const name of combined) hashes.delete(name)
  const temp = mkdtempSync(target + '.tmp-')
  try {
    for (const name of hashes.keys())
      copyFileSync(join(source, name), join(temp, name), constants.COPYFILE_EXCL)
    writeFileSync(join(temp, manifestName), bytes, { flag: 'wx' })
    hashes.set(manifestName, createHash('sha256').update(bytes).digest('hex'))
    const index = [...hashes].map(([name, sha]) => sha + '  ' + name + '\n').join('')
    writeFileSync(join(temp, sums), index, { flag: 'wx' })
    await inspect(temp, options, true)
    renameSync(temp, target)
  } catch (error) {
    rmSync(temp, { recursive: true, force: true, maxRetries: 3 })
    throw error
  }
  return manifest
}

// The optional post-publication check reads the same two public URLs as the app.
// Follow redirects explicitly, without credentials. Never save or run an executable.
async function compare(url, expected, size, request) {
  const signal = AbortSignal.timeout(url === feed ? 30000 : 1800000)
  for (let hop = 0; hop <= 5; hop++) {
    assert.ok(allowedURL(url), 'Unexpected GitHub redirect')
    const res = await request(url, { redirect: 'manual', credentials: 'omit', cache: 'no-store', signal })
    if ([301, 302, 303, 307, 308].includes(res.status)) {
      await res.body?.cancel()
      const location = res.headers.get('location')
      assert.ok(location, 'Missing GitHub redirect')
      const next = new URL(location, url).href
      if (url === feed && tagOf(next)) assert.equal(tagOf(next), version, 'Another release is latest')
      url = next
      continue
    }
    assert.equal(res.status, 200, 'GitHub release asset is unavailable')
    assert.equal(await digest(res.body, size), expected, 'Public release differs from the verified upload')
    return
  }
  throw Error('Too many redirects')
}

export async function verifyFeed(folder, options, request) {
  const { fields, hashes } = await inspect(folder, options, true)
  if (request) {
    await compare(feed, hashes.get(manifestName), lstatSync(join(folder, manifestName)).size, request)
    await compare(installerURL(version), fields.sha256, fields.size, request)
  }
  return fields
}
