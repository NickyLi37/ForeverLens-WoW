// Writes three new addon directories and never overwrites a file. An update moves
// recognized old directories out of AddOns first. Both paths originate in the main process.
// There is no path argument in renderer IPC.
const fs = require('node:fs')
const path = require('node:path')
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
  'ManaGear.lua',
  'Directory.lua',
  'Meter.lua',
  'Review.lua',
  'Sessions.lua',
  'Sample.lua',
  'Theme.lua',
  'Copy.lua',
  'Widgets.lua',
  'ItemCache.lua',
  'Panel.lua',
  'Report.lua',
  'Ranking.lua',
  'PersonalMana.lua',
  'Mana.lua',
  'Actions.lua',
  'Deaths.lua',
  'Glance.lua',
  'Menus.lua',
  'Lab.lua',
  'Minimap.lua',
  'Controller.lua',
  'RaidFaces.tga',
  'DungeonFaces1.tga',
  'DungeonFaces2.tga',
  'Glyphs.tga',
  'Skin.tga',
  ...Array.from({ length: 9 }, (_, i) => 'Hero' + (i + 1) + '.tga'),
  ...Array.from({ length: 28 }, (_, i) => 'Spec' + (i + 1) + '.tga'),
  ...scenes.map((key) => 'Scene' + key + '.tga'),
  'Mark.tga',
  'LICENSE',
  'NOTICE',
  'ForeverLens.toc',
]
const subAddons = {
  ForeverLens_Journal: [
    'Guides.lua',
    'Loot.lua',
    'Odds.lua',
    'JournalTips.lua',
    'Drops.lua',
    'Tactics.lua',
    'Journal.lua',
    'ForeverLens_Journal.toc',
  ],
  ForeverLens_BiS: [
    'BestData.lua',
    'BiSTips.lua',
    'TalentData.lua',
    'GearCN.lua',
    'GearTW.lua',
    'GearEN.lua',
    'Best.lua',
    'ForeverLens_BiS.toc',
  ],
}
const folders = [
  ['ForeverLens', members],
  ['ForeverLens_Journal', subAddons.ForeverLens_Journal],
  ['ForeverLens_BiS', subAddons.ForeverLens_BiS],
]
// The first 1.5.1 playtest still used the monolithic TOC. Match its exact
// load order, not arbitrary locally modified builds with the same version.
const singleFolder = [
  'Locales', 'Core', 'Catalog', 'Guides', 'Loot', 'Odds', 'BestData', 'ItemTips',
  'TalentData', 'GearCN', 'GearTW', 'GearEN', 'Directory', 'Meter', 'Review', 'Sessions',
  'Sample', 'Theme', 'Copy', 'Widgets', 'Panel', 'Report', 'Ranking', 'PersonalMana',
  'Mana', 'Actions', 'Deaths', 'Glance', 'Drops', 'Tactics', 'Journal', 'Best',
  'Menus', 'Lab', 'Minimap', 'Controller',
].map((name) => name + '.lua').join('|')
const tocFiles = (toc) => toc.split(/\r?\n/).map((s) => s.trim())
  .filter((s) => s && !s.startsWith('#')).join('|')
const forForever = (toc) => header(toc, 'Interface').split(/\s*,\s*/).includes('16001') &&
  header(toc, 'AllowLoadGameType') === 'camelot'
const companion = (toc) => header(toc, 'Dependencies') === 'ForeverLens' &&
  header(toc, 'LoadOnDemand') === '1'
const absent = { state: 'unavailable', version: '' }
const stat = (p) => fs.lstatSync(p, { throwIfNoEntry: false })
// lstat inspects the entry itself, including Windows directory junctions.
const normalDir = (p) => stat(p)?.isDirectory()
const regular = (p) => stat(p)?.isFile()
const sameEntry = (a, b) => !!a && !!b && a.dev === b.dev && a.ino === b.ino
// Finder leaves its own file behind in a folder that was emptied by hand.
function emptyDir(p) {
  try {
    return normalDir(p) && fs.readdirSync(p).every((name) => name === '.DS_Store')
  } catch {
    return false
  }
}
function header(toc, name) {
  const lines = toc.split(/\r?\n/).filter((line) => line.trim().startsWith('## ' + name + ':'))
  return lines.length === 1 ? lines[0].slice(lines[0].indexOf(':') + 1).trim() : ''
}
function versionOf(toc) {
  const version = header(toc, 'Version')
  return /^\d+\.\d+\.\d+$/.test(version) ? version : ''
}
// Below zero if a is older than b.
function compareVersions(a, b) {
  const [x, y] = [a, b].map((v) => v.split('.').map(Number))
  return x[0] - y[0] || x[1] - y[1] || x[2] - y[2]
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
  // Logs is missing until the game has run once.
  if (!normalDir(root) || (stat(logs) && !normalDir(logs)) || !client(root)) return
  for (const d of [int, addons]) if (stat(d) && !normalDir(d)) return
  return { root, int, addons, target: path.join(addons, 'ForeverLens') }
}
// Only the nine 512 × 512 portraits need a full MiB of pixels plus the TGA header.
function memberLimit(name) {
  if (name.endsWith('.toc')) return 65536
  return /^Hero[1-9]\.tga$/.test(name) ? 18 + 512 * 512 * 4 : 1024 * 1024
}
function readFolder(dir, name, list, expectedVersion) {
  if (!normalDir(dir)) throw Error('无法读取插件包 / Addon bundle missing.')
  const entries = list.map((fileName) => {
    const file = path.join(dir, fileName)
    const fileInfo = stat(file)
    if (!fileInfo?.isFile() || fileInfo.size > memberLimit(fileName) || !fileInfo.size)
      throw Error('插件文件不完整 / Incomplete addon.')
    return [fileName, fs.readFileSync(file)]
  })
  const tocName = name + '.toc'
  const toc = entries.at(-1)[1].toString()
  const version = versionOf(toc)
  const validCore =
    name !== 'ForeverLens' ||
    /^F\.version = "([^"]+)"\s*$/m.exec(
      entries.find(([fileName]) => fileName === 'Core.lua')[1].toString(),
    )?.[1] === version
  const validSub =
    name === 'ForeverLens' ||
    (version === expectedVersion && companion(toc))
  if (
    !version ||
    !validCore ||
    !validSub ||
    !forForever(toc) ||
    tocFiles(toc) !== list.filter((f) => f.endsWith('.lua')).join('|')
  )
    throw Error('插件包不适用于无限服 / Wrong addon bundle.')
  return { name, tocName, entries, version }
}
function readPayload(root) {
  const core = readFolder(root, 'ForeverLens', members)
  const parent = path.dirname(root)
  const packages = [core]
  for (const [subName, list] of folders.slice(1)) {
    packages.push(readFolder(path.join(parent, subName), subName, list, core.version))
  }
  const allEntries = packages.flatMap((p) => p.entries.map(([f, bytes]) => [p.name + '/' + f, bytes]))
  return { entries: core.entries, allEntries, packages, version: core.version }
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
  const limit = memberLimit(file)
  try {
    const entry = stat(location)
    if (!entry?.isFile() || !entry.size || entry.size > limit) return { issue }
    return { bytes: canonical(file, fs.readFileSync(location)) }
  } catch {
    // A manager may still have this member open during an update.
    return { issue: { ...issue, unreadable: true } }
  }
}
function checkFiles(addonsDir, pkg) {
  const coreTarget = path.join(addonsDir, 'ForeverLens')
  // Read the TOC once. Even an incomplete older addon can report its version.
  const toc = installedFile(coreTarget, 'ForeverLens.toc', '')
  if (toc.issue) return toc.issue
  const main = toc.bytes.toString('utf8')
  const version = versionOf(main)
  if (!version) return { state: 'different', version, file: 'ForeverLens.toc' }
  const order = compareVersions(version, pkg.version)
  const legacy = version === '1.5.1' && forForever(main) && tocFiles(main) === singleFolder
  if (order || legacy) {
    // Recognize a partial migration without treating a user's similarly named
    // directory, a junction or a newer companion as an old addon to move.
    const split = tocFiles(main).split('|').includes('ItemCache.lua')
    for (const part of pkg.packages.slice(1)) {
      const dir = path.join(addonsDir, part.name)
      const issue = { state: 'different', version, file: part.name + '/' + part.tocName }
      if (!stat(dir) || emptyDir(dir)) {
        if (order > 0 && split) return issue
        continue
      }
      if (!normalDir(dir)) return issue
      const found = installedFile(dir, part.tocName, version)
      if (found.issue) return { ...found.issue, file: issue.file }
      const sub = found.bytes.toString('utf8')
      const v = versionOf(sub)
      if (!v || !forForever(sub) || !companion(sub) ||
          (order > 0 ? v !== version : compareVersions(v, pkg.version) > 0)) return issue
    }
    return { state: order > 0 ? 'newer' : 'older', version, expectedVersion: pkg.version }
  }
  for (const part of pkg.packages) {
    const dir = path.join(addonsDir, part.name)
    if (!normalDir(dir))
      return {
        state: 'different',
        version,
        file: part.name === 'ForeverLens' ? 'ForeverLens.toc' : part.name + '/' + part.tocName,
      }
    for (const [name, expected] of part.entries) {
      const { bytes, issue } =
        part.name === 'ForeverLens' && name === 'ForeverLens.toc'
          ? toc
          : installedFile(dir, name, version)
      if (issue) {
        return part.name === 'ForeverLens'
          ? issue
          : { ...issue, file: part.name + '/' + name }
      }
      if (!bytes.equals(canonical(name, expected)))
        return {
          state: 'different',
          version,
          file: part.name === 'ForeverLens' ? name : part.name + '/' + name,
        }
    }
  }
  return { state: 'current', version }
}
function status(dir, bundle) {
  try {
    const game = layout(dir)
    if (!game) return absent
    const pkg = readPayload(bundle)
    const coreMissing = !stat(game.target) || emptyDir(game.target)
    if (coreMissing) {
      const subPresent = folders
        .slice(1)
        .some(([name]) => {
          const p = path.join(game.addons, name)
          return stat(p) && !emptyDir(p)
        })
      return subPresent
        ? { state: 'different', version: '', file: 'ForeverLens.toc' }
        : { state: 'missing', version: pkg.version }
    }
    if (!normalDir(game.target)) return { ...absent, state: 'different' }
    return checkFiles(game.addons, pkg)
  } catch {
    return absent
  }
}
function install(dir, bundle) {
  const game = layout(dir)
  if (!game) throw Error('请先选择无限服的 Logs 目录 / Select _forever_ logs first.')
  const payload = readPayload(bundle)
  const targets = payload.packages.map((part) => {
    const target = path.join(game.addons, part.name)
    const reused = emptyDir(target)
    if (stat(target) && !reused)
      throw Error('已保留现有插件，未覆盖文件 / Existing addon preserved.')
    return { part, target, reused, dirInfo: null }
  })
  const created = []
  const ownTarget = (item) => layout(dir) && sameEntry(item.dirInfo, stat(item.target))
  try {
    for (const p of [game.int, game.addons]) {
      if (!stat(p)) fs.mkdirSync(p)
      if (!normalDir(p)) throw Error()
    }
    for (const item of targets) {
      if (!item.reused) fs.mkdirSync(item.target)
      item.dirInfo = stat(item.target)
      if (!item.dirInfo?.isDirectory()) throw Error()
    }
    // Publish the main TOC only after both load-on-demand parts are ready.
    const [core, ...modules] = targets
    const batches = [
      [core, core.part.entries.slice(0, -1)],
      ...modules.map((item) => [item, item.part.entries]),
      [core, core.part.entries.slice(-1)],
    ]
    for (const [item, entries] of batches) {
      for (const [name, bytes] of entries) {
        if (!ownTarget(item)) throw Error()
        const dest = path.join(item.target, name)
        const fd = fs.openSync(dest, 'wx')
        try {
          // A failed write (e.g. no free space) can still create a short file.
          // Record its identity immediately so retry can cleanly start over.
          const entry = { item, dest, bytes, info: fs.fstatSync(fd), complete: false }
          created.push(entry)
          fs.writeFileSync(fd, bytes)
          entry.complete = true
        } finally {
          fs.closeSync(fd)
        }
        if (!regular(dest) || !fs.readFileSync(dest).equals(bytes)) throw Error()
      }
    }
    const result = status(dir, bundle)
    if (result.state !== 'current') throw Error()
    return result
  } catch {
    // Only undo this call's files and only if their contents are unchanged.
    for (const { item, dest, bytes, info, complete } of created.reverse()) {
      try {
        if (!ownTarget(item)) continue
        const current = stat(dest)
        if (!current?.isFile() || !sameEntry(info, current) || current.size > bytes.length) continue
        const expected = complete ? bytes : bytes.subarray(0, current.size)
        if (fs.readFileSync(dest).equals(expected)) fs.unlinkSync(dest)
      } catch {}
    }
    for (const item of [...targets].reverse()) {
      try {
        if (!item.reused && ownTarget(item)) fs.rmdirSync(item.target)
      } catch {}
    }
    throw Error(
      '安装未完成，请检查权限或手动复制插件 / Check permissions or copy the addon manually.',
    )
  }
}
// The whole old directory moves up beside AddOns, where the game loads nothing, so
// files changed by hand survive too. Settings live in WTF and are not touched.
function update(dir, bundle) {
  const game = layout(dir)
  const { state, version } = status(dir, bundle)
  if (!game || state !== 'older')
    throw Error('没有可更新的插件 / No addon to update here.')
  const existing = folders
    .map(([name]) => ({ name, src: path.join(game.addons, name) }))
    .filter(({ name, src }) => name === 'ForeverLens' || (stat(src) && !emptyDir(src)))
  for (const item of existing) {
    item.info = stat(item.src)
    if (!item.info?.isDirectory()) throw Error('没有可更新的插件 / No addon to update here.')
  }
  let suffix = '-' + version
  for (
    let n = 2;
    existing.some(({ name }) => stat(path.join(game.int, name + suffix)));
    n++
  )
    suffix = '-' + version + '-' + n
  const backup = 'ForeverLens' + suffix
  const movedPairs = []
  function restore() {
    const failed = []
    for (const { src, dst, info } of movedPairs.reverse()) {
      try {
        // Never rename over a new directory created by another manager.
        if (!layout(dir) || stat(src) || !sameEntry(info, stat(dst))) throw Error()
        fs.renameSync(dst, src)
      } catch {
        failed.push(path.join('Interface', path.basename(dst)))
      }
    }
    if (failed.length) {
      const kept = failed.join(', ')
      throw Error(
        '更新未完成。请先保留 AddOns 中的同名文件夹，再把 ' + kept +
          ' 移回 AddOns 并去掉版本后缀 / Update failed. Keep any conflicting AddOns folders. Move ' +
          kept + ' back into AddOns and remove the version suffix.',
      )
    }
  }
  try {
    for (const item of existing) {
      const dst = path.join(game.int, item.name + suffix)
      if (!layout(dir) || stat(dst) || !sameEntry(item.info, stat(item.src))) throw Error()
      fs.renameSync(item.src, dst)
      movedPairs.push({ ...item, dst })
    }
  } catch {
    restore()
    // Windows refuses while the game or an addon manager has a file open.
    throw Error(
      '未能移动旧插件。请退出游戏后重试，仍然不行就检查 Interface 和 AddOns 文件夹的写入权限 / ' +
        'Could not move the old addon. Close the game and try again. If that does not help, check that you may write to the Interface and AddOns folders.',
    )
  }
  try {
    return { ...install(dir, bundle), backup }
  } catch {
    restore()
    throw Error(
      '更新未完成，已恢复旧插件。请检查权限和磁盘空间 / Update failed and the old addon is back. Check permissions and disk space.',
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
    if (game) for (const [name] of folders) {
      const folder = path.join(game.addons, name)
      if (normalDir(folder)) return folder
    }
  }
  throw Error('无法打开插件目录 / Addon folder unavailable.')
}
module.exports = { status, install, update, openable, members, subAddons, folders, readPayload }
