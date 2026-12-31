// The guide data in use: those that came with the program, or newer ones from a pack.
const fs = require('node:fs')
const path = require('node:path')
const { fail, lengthOf } = require('./download.cjs')
const { maxBody, maxHeader, openPack } = require('./content-pack.cjs')
const { writePrivateFile } = require('./preferences.cjs')
const { smallFile } = require('./updater.cjs')
const own = require('../src/content.json')

/**
 * `copy` gives the program's own copy of a Lua file. `note` writes down why a pack was not used.
 * A pack that arrives while the page is open waits for the next start, or until it is opened.
 */
function contentStore({ dir, current, copy, key, note = () => {}, builtIn = own }) {
  const folder = path.join(dir, 'guide-data')
  const file = path.join(folder, 'ForeverLens-Guides.flpack')
  // One number each: the data that were given up, and those that the page has just failed with.
  const refusal = path.join(folder, 'refused')
  const failure = path.join(folder, 'failed')
  let pack, waiting, failed
  const used = () => pack?.header ?? builtIn
  const numberIn = (name) => Number(smallFile(name, 8)?.toString()) || 0
  /** The number that only comes back when the player asks for it. */
  const refused = () => numberIn(refusal)
  function remove(name) {
    try { fs.unlinkSync(name) } catch {}
  }
  function mark(name, number) {
    try { writePrivateFile(name, String(number)) } catch {}
  }
  /** Reads the stored pack again. Whatever is wrong with it, the program's own data stay in use. */
  function open() {
    pack = waiting = undefined
    // Only the very next start is their second try.
    failed = numberIn(failure)
    remove(failure)
    if (!lengthOf(file)) return
    try {
      const found = openPack(read(file), { current, copy, key })
      const { number } = found.header
      if (number > builtIn.number && number !== refused()) pack = found
      else remove(file)
    } catch (error) {
      note({ name: 'GuideData', message: error.message })
      // One for a newer program waits for it, and one that cannot be read just now may be fine.
      if (['integrity', 'content'].includes(error.reason)) remove(file)
    }
  }
  function read(from) {
    if (lengthOf(from) > maxHeader + 1 + maxBody) fail('integrity')
    return fs.readFileSync(from)
  }
  /** Checks all of a pack and stores it. Only the finished file gets its name. */
  function keep(bytes) {
    const { header } = openPack(bytes, { current, copy, key })
    const { number } = header
    if (number <= used().number || number < waiting?.number) fail('old')
    fs.mkdirSync(folder, { recursive: true })
    if (!fs.lstatSync(folder).isDirectory()) fail('disk')
    writePrivateFile(file, bytes)
    if (number === refused()) remove(refusal)
    waiting = header
  }
  /**
   * The page failed with the data in use, which need not be their fault. It is loaded again with the
   * program's own, and they wait for the next start. When that fails as well, they are given up.
   */
  function setAside() {
    if (!pack) return
    const { number } = pack.header
    note({ name: 'GuideData', message: 'page failed with ' + number })
    const twice = failed === number
    mark(twice ? refusal : failure, number)
    if (!twice) waiting ??= pack.header
    else if (!waiting) remove(file)
    pack = undefined
    return twice ? 'refused' : 'waiting'
  }
  /** The player goes back to the program's own data. An automatic check does not bring these again. */
  function giveUp() {
    mark(refusal, (waiting ?? used()).number)
    remove(file)
    pack = waiting = undefined
  }
  return {
    folder, open, read, keep, setAside, giveUp, refused, used,
    waiting: () => waiting,
    /** The page fails without them too, so they were not the reason. */
    acquit: () => remove(failure),
    /** The tables for the page, or nothing when it uses its own. */
    tables: () => pack?.tables,
    /** Bytes for the addon installer, by folder and file name. */
    lua: () => pack?.lua,
  }
}
/** The addons that come with the program. */
const addonsOf = (app) => app.isPackaged ? path.join(process.resourcesPath, 'AddOns') : path.join(__dirname, '../addon')
function guideData(app, note) {
  const addons = addonsOf(app)
  return contentStore({
    dir: app.getPath('userData'), current: app.getVersion(), note,
    copy: (name) => fs.readFileSync(path.join(addons, name), 'utf8').replaceAll('\r\n', '\n'),
  })
}
module.exports = { contentStore, guideData, addonsOf }
