// Only a new ForeverLens directory, never an updater. Both paths originate in
// the main process. There is no path argument in renderer IPC.
const fs = require('node:fs')
const path = require('node:path')
const { hash } = require('node:crypto')
const scenes = [
  33,
  34,
  36,
  43,
  47,
  48,
  70,
  90,
  109,
  129,
  189,
  209,
  229,
  '229-upper',
  230,
  249,
  289,
  329,
  349,
  389,
  429,
  2959,
  2970,
  2974,
  2981,
  2994,
  2998,
  2999,
  3001,
  3039,
  3052,
  3065,
]
const members = [
  'Locales.lua',
  'Core.lua',
  'Catalog.lua',
  'Guides.lua',
  'Loot.lua',
  'Directory.lua',
  'Meter.lua',
  'Review.lua',
  'Sessions.lua',
  'Sample.lua',
  'Theme.lua',
  'Copy.lua',
  'Widgets.lua',
  'Panel.lua',
  'Report.lua',
  'Ranking.lua',
  'Actions.lua',
  'Deaths.lua',
  'Glance.lua',
  'Drops.lua',
  'Tactics.lua',
  'Journal.lua',
  'Menus.lua',
  'Lab.lua',
  'Minimap.lua',
  'Controller.lua',
  'RaidFaces.tga',
  'DungeonFaces1.tga',
  'DungeonFaces2.tga',
  'Glyphs.tga',
  'Shapes.tga',
  ...scenes.map((key) => 'Scene' + key + '.tga'),
  'Mark.tga',
  'LICENSE',
  'NOTICE',
  'ForeverLens.toc',
]
const absent = { state: 'unavailable', version: '' }
const stat = (p) => fs.lstatSync(p, { throwIfNoEntry: false })
// lstat inspects the entry itself, including Windows directory junctions.
const normalDir = (p) => stat(p)?.isDirectory()
const regular = (p) => stat(p)?.isFile()
const sameEntry = (a, b) => !!a && !!b && a.dev === b.dev && a.ino === b.ino
function header(toc, name) {
  const lines = toc.split(/\r?\n/).filter((line) => line.trim().startsWith('## ' + name + ':'))
  return lines.length === 1 ? lines[0].slice(lines[0].indexOf(':') + 1).trim() : ''
}
function versionOf(toc) {
  const version = header(toc, 'Version')
  return /^\d+\.\d+\.\d+$/.test(version) ? version : ''
}
// Windows keeps Wow.exe beside Logs. macOS keeps the game's application there.
const client = (root) =>
  regular(path.join(root, 'Wow.exe')) || normalDir(path.join(root, 'World of Warcraft.app'))
function layout(dir) {
  if (typeof dir !== 'string' || !path.isAbsolute(dir) || /^[\\/]{2}/.test(dir)) return
  const logs = path.resolve(dir)
  const root = path.dirname(logs)
  if (
    path.basename(logs).toLowerCase() !== 'logs' ||
    path.basename(root).toLowerCase() !== '_forever_'
  )
    return
  const int = path.join(root, 'Interface'),
    addons = path.join(int, 'AddOns')
  if (![root, logs].every(normalDir) || !client(root)) return
  for (const d of [int, addons]) if (stat(d) && !normalDir(d)) return
  return { root, int, addons, target: path.join(addons, 'ForeverLens') }
}
function readPayload(root) {
  if (!normalDir(root)) throw Error('无法读取插件包 / Addon bundle missing.')
  const entries = members.map((name) => {
    const file = path.join(root, name)
    const fileInfo = stat(file)
    if (!fileInfo?.isFile() || fileInfo.size > 1024 * 1024 || !fileInfo.size)
      throw Error('插件文件不完整 / Incomplete addon.')
    return [name, fs.readFileSync(file)]
  })
  const toc = entries.at(-1)[1].toString()
  const version = versionOf(toc)
  const core = entries.find(([name]) => name === 'Core.lua')[1].toString()
  if (
    !version ||
    /^F\.version = "([^"]+)"\s*$/m.exec(core)?.[1] !== version ||
    header(toc, 'Interface') !== '16001' ||
    header(toc, 'AllowLoadGameType') !== 'camelot' ||
    toc
      .split(/\r?\n/)
      .map((x) => x.trim())
      .filter((x) => x && !x.startsWith('#'))
      .join('|') !== members.filter((f) => f.endsWith('.lua')).join('|')
  )
    throw Error('插件包不适用于无限服 / Wrong addon bundle.')
  return { entries, version }
}
// A manager may have rewritten LF as CRLF. Preserve all other bytes, including
// invalid UTF-8, and never normalize binary textures.
function canonical(name, bytes) {
  if (name.endsWith('.tga') || !bytes.includes('\r\n')) return bytes
  return Buffer.from(bytes.toString('latin1').replaceAll('\r\n', '\n'), 'latin1')
}
function installedFile(target, file, version) {
  const issue = { state: 'different', version, file }
  const location = path.join(target, file)
  const limit = file === 'ForeverLens.toc' ? 65536 : 1024 * 1024
  try {
    const entry = stat(location)
    if (!entry?.isFile() || !entry.size || entry.size > limit) return { issue }
    return { bytes: canonical(file, fs.readFileSync(location)) }
  } catch {
    // A manager may still have this member open during an update.
    return { issue: { ...issue, unreadable: true } }
  }
}
function checkFiles(target, pkg) {
  // Read the TOC once. Even an incomplete older addon can report its version.
  const toc = installedFile(target, 'ForeverLens.toc', '')
  if (toc.issue) return toc.issue
  const version = versionOf(toc.bytes.toString('utf8'))
  if (!version) return { state: 'different', version, file: 'ForeverLens.toc' }
  if (version !== pkg.version) return { state: 'different', version, expectedVersion: pkg.version }
  const storeHashes = require('./store-addon.json')
  let edition
  for (const [name, expected] of pkg.entries) {
    const { bytes, issue } = name === 'ForeverLens.toc' ? toc : installedFile(target, name, version)
    if (issue) return issue
    const same = bytes.equals(canonical(name, expected))
    if (!Object.hasOwn(storeHashes, name)) {
      if (!same) return { state: 'different', version, file: name }
      continue
    }
    // Every variant file must belong to the same build. A flag, version string,
    // or even a mixture of authentic files is not enough to identify a release.
    if (!same && hash('sha256', bytes) !== storeHashes[name])
      return { state: 'different', version, file: name }
    const kind = same ? 'companion' : 'store'
    if (edition && kind !== edition) return { state: 'different', version, mixed: true }
    edition = kind
  }
  return edition === 'store'
    ? { state: 'current', version, edition }
    : { state: 'current', version }
}
function status(dir, bundle) {
  try {
    const game = layout(dir)
    if (!game) return absent
    if (!stat(game.target)) return { state: 'missing', version: readPayload(bundle).version }
    if (!normalDir(game.target)) return { ...absent, state: 'different' }
    return checkFiles(game.target, readPayload(bundle))
  } catch {
    return absent
  }
}
function install(dir, bundle) {
  const game = layout(dir)
  if (!game) throw Error('请先选择无限服的 Logs 目录 / Select _forever_ logs first.')
  if (stat(game.target)) throw Error('已保留现有插件，未覆盖文件 / Existing addon preserved.')
  const payload = readPayload(bundle)
  const created = []
  let installedDir
  const ownDir = () => layout(dir) && sameEntry(installedDir, stat(game.target))
  try {
    for (const p of [game.int, game.addons]) {
      if (!stat(p)) fs.mkdirSync(p)
      if (!normalDir(p)) throw Error()
    }
    fs.mkdirSync(game.target)
    installedDir = stat(game.target)
    if (!installedDir?.isDirectory()) throw Error()
    // Publish the TOC last. Never follow or overwrite a destination file.
    for (const [name, bytes] of payload.entries) {
      if (!ownDir()) throw Error()
      const dest = path.join(game.target, name)
      const fd = fs.openSync(dest, 'wx')
      try {
        // A failed write (e.g. no free space) can still create a short file.
        // Record its identity immediately so retry can cleanly start over.
        const entry = { dest, bytes, info: fs.fstatSync(fd), complete: false }
        created.push(entry)
        fs.writeFileSync(fd, bytes)
        entry.complete = true
      } finally {
        fs.closeSync(fd)
      }
      if (!regular(dest) || !fs.readFileSync(dest).equals(bytes)) throw Error()
    }
    const result = status(dir, bundle)
    if (result.state !== 'current') throw Error()
    return result
  } catch {
    // Only undo this call's files and only if their contents are unchanged.
    for (const { dest, bytes, info, complete } of created.reverse()) {
      try {
        if (!ownDir()) break
        const current = stat(dest)
        if (!current?.isFile() || !sameEntry(info, current) || current.size > bytes.length) continue
        const expected = complete ? bytes : bytes.subarray(0, current.size)
        if (fs.readFileSync(dest).equals(expected)) fs.unlinkSync(dest)
      } catch {}
    }
    try {
      if (ownDir()) fs.rmdirSync(game.target)
    } catch {}
    throw Error(
      '安装未完成，请检查权限或手动复制插件 / Check permissions or copy the addon manually.',
    )
  }
}
function openable(dir, bundle, action) {
  if (action === 'source') {
    readPayload(bundle)
    return bundle
  }
  if (action === 'target') {
    const game = layout(dir)
    if (game && normalDir(game.target)) return game.target
  }
  throw Error('无法打开插件目录 / Addon folder unavailable.')
}
module.exports = { status, install, openable, members, readPayload }
