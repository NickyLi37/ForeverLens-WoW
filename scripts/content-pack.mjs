// Guide data in a file of its own. docs/RELEASE.md says what is in it and how it is published.
//   npm run content                      number the tables, write the addon data, open the pack as the app would
//   npm run content:sign                 on the release machine: the signed pack and its list, ready to upload
//   npm run content:verify -- <folder>   check both on any computer
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { createHash, generateKeyPairSync, sign } from 'node:crypto'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { brotliCompressSync, constants } from 'node:zlib'
import pkg from '../package.json' with { type: 'json' }
import pack from '../desktop/content-pack.cjs'
import shapes from '../desktop/content-shape.cjs'
import lua from '../desktop/lua-data.cjs'
import manifest from '../desktop/update-manifest.cjs'
import { loadKey } from './release-key.mjs'

const listed = 'src/content.json'
// The first version that reads guide data.
const first = '1.7.0'
export const running = manifest.newer(first, pkg.version) ? first : pkg.version
const sha256 = (data) => createHash('sha256').update(data).digest('hex')
const read = (name) => readFileSync(name, 'utf8').replaceAll('\r\n', '\n')

/**
 * What both ends get. The number belongs to exactly this. `text` gives a file of the pack. The addon's
 * have texts of their own, such as translations, and a first line that only repeats the number.
 */
export function digestOf(text) {
  const hash = createHash('sha256')
  for (const name of pack.names) {
    if (name === listed) continue
    const says = name.endsWith('.lua')
      ? text(name).replace(/^-- Guide data .*\n/, '') : JSON.stringify(JSON.parse(text(name)))
    hash.update(name + '\n' + says + '\n')
  }
  return hash.digest('hex')
}
/** What a program needs to know to use the data: the shapes, and the code around the Lua data. */
export function codeOf(files) {
  return sha256(JSON.stringify([
    pack.format, shapes.tables, pack.luaFiles.map((name) => [name, lua.codeOf(files[name])]),
  ]))
}
/** The Lua data as the last build wrote them, and the tables without spaces. */
export function contentFiles() {
  return Object.fromEntries(pack.names.map((name) => [
    name, name.endsWith('.lua') ? read('addon/' + name) : JSON.stringify(JSON.parse(read(name))),
  ]))
}
/** The complete file. `signer` gets the bytes to sign and returns the signature. */
export function makePack(files, { number, date, program }, signer, quality = 11) {
  const text = Buffer.from(JSON.stringify(files))
  const body = brotliCompressSync(text, {
    params: {
      [constants.BROTLI_PARAM_QUALITY]: quality, [constants.BROTLI_PARAM_LGWIN]: 24,
      [constants.BROTLI_PARAM_SIZE_HINT]: text.length,
    },
  })
  const header = {
    product: 'ForeverLens', kind: 'guides', format: pack.format, number, date, program,
    size: body.length, unpacked: text.length, sha256: sha256(body),
  }
  const line = JSON.stringify({ ...header, signature: signer(pack.signedBytes(header)).toString('base64') })
  return Buffer.concat([Buffer.from(line + '\n'), body])
}
const signing = (key) => (bytes) => sign(null, bytes, key)
const copyFrom = (files) => (name) => files[name]

/** Both files of a folder, checked with the publisher's key and nothing else beside them. */
export function verifyPack(folder, files, key) {
  const names = readdirSync(folder)
  const name = names.find((one) => one !== pack.listName)
  const bytes = readFileSync(join(folder, name))
  const { header } = pack.openPack(bytes, { current: running, copy: copyFrom(files), key })
  assert.deepEqual(names.sort(), [pack.listName, pack.packName(header.number)].sort(), 'Unexpected or missing files')
  const list = readFileSync(join(folder, pack.listName))
  assert.ok(list.equals(bytes.subarray(0, list.length)) && list.at(-1) === 10, 'The list belongs to another pack')
  return header
}
export function writePack(folder, files, content, signer, key, quality) {
  const target = resolve(folder)
  assert.ok(!existsSync(target), 'This pack exists already: ' + target)
  const bytes = makePack(files, content, signer, quality)
  mkdirSync(resolve(target, '..'), { recursive: true })
  const temp = mkdtempSync(target + '.tmp-')
  try {
    writeFileSync(join(temp, pack.packName(content.number)), bytes, { flag: 'wx' })
    writeFileSync(join(temp, pack.listName), bytes.subarray(0, bytes.indexOf(10) + 1), { flag: 'wx' })
    const header = verifyPack(temp, files, key)
    renameSync(temp, target)
    return header
  } catch (error) {
    rmSync(temp, { recursive: true, force: true, maxRetries: 3 })
    throw error
  }
}

const today = () => new Date().toLocaleDateString('sv')
/** The next number if a table has changed. The first run writes down what number 1 stands for. */
export function numbered(content, digest, day = today()) {
  if (content.digest === digest) return content
  return { ...content, number: content.number + (content.digest ? 1 : 0), date: day, digest }
}
function released(version) {
  const quiet = { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], windowsHide: true }
  try {
    return !!execFileSync('git', ['tag', '--list', 'v' + version], quiet).trim()
  } catch {
    return false
  }
}
/** Data with other code need a program that knows it. One that is out refuses them, whatever they say. */
export function fitting(content, code, out = released) {
  if (content.code === code) return content
  assert.ok(!out(running), 'The shapes or helper functions have changed since ' + running +
    ' was released. Raise the version in package.json first')
  return { ...content, program: running, code }
}
const save = (content) => writeFileSync(listed, JSON.stringify(content, null, 2) + '\n')
const generate = (...args) => execFileSync(process.execPath, ['addon-catalog.mjs', ...args], { stdio: 'inherit' })
const told = ({ number, date, program, size }) =>
  number + ' · ' + date + ' · for desktop ' + program + ' or newer · ' + (size / 1e6).toFixed(2) + ' MB'

/** Writes the addon data. If anything in them or in the tables has changed, all of it gets a new number. */
export function renumber() {
  const before = JSON.parse(read(listed))
  generate('--write')
  const files = contentFiles()
  const content = numbered(fitting(before, codeOf(files)), digestOf(copyFrom(files)))
  if (content === before) return { before, content, files }
  save(content)
  // The first line of every Lua file names the number.
  generate('--write')
  return { before, content, files: contentFiles() }
}

async function main([command, folder]) {
  if (command === '--verify') {
    assert.ok(folder, 'Pass the folder with the pack and its list')
    // A fresh checkout does not have the addon data yet.
    generate()
    console.log('Verified guide data', told(verifyPack(resolve(folder), contentFiles())))
    return
  }
  assert.ok(!command || command === '--sign', 'Unknown option ' + command)
  if (command === '--sign') {
    const key = loadKey()
    assert.equal(execFileSync('git', ['status', '--porcelain'], { encoding: 'utf8' }), '', 'Commit the reviewed data first')
    generate()
    const files = contentFiles()
    const content = JSON.parse(files[listed])
    assert.ok(content.digest === digestOf(copyFrom(files)) && content.code === codeOf(files), 'Run npm run content and commit first')
    const target = 'release/ForeverLens-Guides-' + content.number
    console.log('Signed guide data', told(writePack(target, files, content, signing(key))))
    console.log('Ready to attach to the prerelease "guides":', resolve(target))
    return
  }
  const { before, content, files } = renumber()
  // The app's own checks, with a key that nobody keeps.
  const { privateKey, publicKey } = generateKeyPairSync('ed25519')
  const { header } = pack.openPack(makePack(files, content, signing(privateKey)), {
    current: running, copy: copyFrom(files), key: publicKey,
  })
  console.log(before.number === content.number ? 'Guide data unchanged:' : 'New guide data:', told(header))
}
if (import.meta.url === pathToFileURL(process.argv[1]).href) await main(process.argv.slice(2))
