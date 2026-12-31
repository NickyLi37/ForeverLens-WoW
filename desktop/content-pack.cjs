// Guide data in one signed file: tables for the page and Lua data for the addon. The first line is a
// signed header, the rest a Brotli stream. docs/RELEASE.md describes the format and how it is made.
// Nothing in a pack is run, and nothing is used before all of it was checked.
const { createHash } = require('node:crypto')
const { brotliDecompressSync } = require('node:zlib')
const { dataFiles, dataOf } = require('./addon.cjs')
const { tables, misfit } = require('./content-shape.cjs')
const { fail } = require('./download.cjs')
const own = require('../src/gear/best.json')
const { strange } = require('./lua-data.cjs')
const { releases, assetURL, newer, signed } = require('./update-manifest.cjs')

const format = 1
const maxHeader = 1024
const maxBody = 8 * 1024 * 1024
const maxUnpacked = 32 * 1024 * 1024
const extension = 'flpack'
const listName = 'ForeverLens-Guides.json'
const packName = (number) => 'ForeverLens-Guides-' + number + '.' + extension
// One prerelease keeps them all. The latest release belongs to the program.
const place = releases + 'download/guides/'
const listURL = place + listName
const packURL = (number) => place + packName(number)
function allowedURL(value) {
  const url = URL.parse(value)?.href
  const number = /-([1-9]\d{0,5})\.flpack$/.exec(url)?.[1]
  return assetURL(value) || url === listURL || (!!number && url === packURL(number))
}

const luaFiles = Object.entries(dataFiles).flatMap(([folder, files]) => files.map((file) => folder + '/' + file))
const names = [...Object.keys(tables), ...luaFiles]

const fields = ['product', 'kind', 'format', 'number', 'date', 'program', 'size', 'unpacked', 'sha256']
/** `kind` stands where an installer list has its platform, so neither can pass for the other. */
const signedBytes = (header) => Buffer.from(JSON.stringify(fields.map((name) => header[name])))
const count = (value, max) => Number.isSafeInteger(value) && value > 0 && value <= max

/** The signed first line. It alone tells whether there are newer data. */
function readHeader(bytes, key) {
  let data
  try {
    data = JSON.parse(bytes.toString('utf8'))
  } catch {
    fail('integrity')
  }
  if (
    bytes.length > maxHeader || typeof data !== 'object' || !data || Object.keys(data).length !== fields.length + 1 ||
    data.product !== 'ForeverLens' || data.kind !== 'guides' || !count(data.format, 999) || !count(data.number, 999999) ||
    misfit('day', data.date) || misfit('version', data.program) || !count(data.size, maxBody) ||
    !count(data.unpacked, maxUnpacked) || misfit('digest', data.sha256) ||
    !signed(signedBytes(data), data.signature, key)
  ) fail('integrity')
  return data
}
/** Data for a newer program are no use here, and the player learns which version they need. */
function fits(header, current) {
  if (newer(header.program, current)) throw Object.assign(Error('program'), { reason: 'program', needs: header.program })
  if (header.format !== format) fail('content')
}

/**
 * Opens a pack or throws. `copy` gives the program's own copy of a Lua file, whose helper functions
 * are the only code that the file in the pack may have.
 */
function openPack(bytes, { current, copy, key }) {
  const line = bytes.subarray(0, maxHeader + 1).indexOf(10)
  if (line < 0) fail('integrity')
  const header = readHeader(bytes.subarray(0, line), key)
  fits(header, current)
  const body = bytes.subarray(line + 1)
  if (body.length !== header.size || createHash('sha256').update(body).digest('hex') !== header.sha256) fail('integrity')
  let files
  try {
    const text = brotliDecompressSync(body, { maxOutputLength: header.unpacked })
    if (text.length !== header.unpacked) throw Error()
    files = JSON.parse(text.toString('utf8'))
  } catch {
    fail('integrity')
  }
  const wrong = check(files, header, copy)
  if (wrong) throw Object.assign(Error(wrong), { reason: 'content' })
  return {
    header,
    tables: Object.fromEntries(Object.keys(tables).map((name) => [name, files[name]])),
    lua: new Map(luaFiles.map((name) => [name, Buffer.from(files[name])])),
  }
}
/** What one table asks another for, or the page of this program by name, has to be there. */
function missing(all) {
  const guides = ['raids', 'dungeons'].flatMap((name) => Object.values(all['src/guides/' + name + '.json']))
  const notes = Object.values(all['src/guides/trash.json']).flatMap((page) => page.rows)
  for (const { sources } of [...guides, ...notes])
    for (const key of sources) if (!Object.hasOwn(all['src/guides/sources.json'], key)) return 'no source ' + key
  for (const { id, tree } of own.sets) {
    if (!all['src/gear/best.json'].sets.some((set) => set.id === id && set.tree === tree)) return 'no gear list ' + id
    if (!Object.hasOwn(all['src/gear/plans.json'], id)) return 'no build ' + id
    if (!Object.hasOwn(all['src/gear/talents.json'], tree)) return 'no talents ' + tree
  }
  const { items, bosses, zones } = all['src/gear/loot.json']
  const known = new Set(items.map(([id]) => id))
  const places = Object.values(zones).flat().flatMap(({ items: found, recipes = [] }) => [...found, ...recipes])
  for (const id of [...Object.values(bosses).flat(), ...places]) if (!known.has(id)) return 'no item ' + id
}
/** What is wrong with the contents, or nothing. The publisher runs the same check before signing. */
function check(files, header, copy) {
  if (typeof files !== 'object' || !files || Array.isArray(files)) return 'no list of files'
  if (Object.keys(files).sort().join('|') !== [...names].sort().join('|')) return 'another list of files'
  for (const name of names) if (typeof files[name] !== 'string') return name + ' is no text'
  const all = {}
  for (const [name, shape] of Object.entries(tables)) {
    try {
      all[name] = JSON.parse(files[name])
    } catch {
      return name + ' is no table'
    }
    const found = misfit(shape, all[name])
    if (found) return name + found
  }
  for (const key of ['number', 'date', 'program'])
    if (all['src/content.json'][key] !== header[key]) return 'another ' + key + ' inside'
  const gap = missing(all)
  if (gap) return gap
  for (const name of luaFiles) {
    const mark = dataOf(Buffer.from(files[name].slice(0, 80)))
    if (mark?.number !== header.number || mark.date !== header.date) return name + ' belongs to other data'
    const found = strange(files[name], copy(name))
    if (found) return name + ': ' + found
  }
}
module.exports = {
  format, extension, listName, packName, listURL, packURL, allowedURL, maxHeader, maxBody, luaFiles, names, signedBytes,
  readHeader, fits, openPack, check,
}
