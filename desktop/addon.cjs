// Writes three new addon directories and never overwrites a file. A repair only adds what an
// installation of the same version has lost. An update moves recognized old directories out of
// AddOns first. Both paths originate in the main process.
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
  'Breakdown.lua',
  'MeterOption.lua',
  'Enemies.lua',
  'Review.lua',
  'Pulls.lua',
  'Sessions.lua',
  'Sample.lua',
  'Theme.lua',
  'Copy.lua',
  'Links.lua',
  'Share.lua',
  'Arrival.lua',
  'Widgets.lua',
  'ItemCache.lua',
  'Player.lua',
  'Panel.lua',
  'Header.lua',
  'Report.lua',
  'Parts.lua',
  'Party.lua',
  'Overview.lua',
  'Evening.lua',
  'Start.lua',
  'Home.lua',
  'Ranking.lua',
  'PersonalMana.lua',
  'MyMana.lua',
  'Mana.lua',
  'EnemyImport.lua',
  'WildSpirits.lua',
  'Actions.lua',
  'Deaths.lua',
  'Glance.lua',
  'Intro.lua',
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
    'Trash.lua',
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
// Generated data. Their first line tells which guide data they are, and a pack brings newer ones.
const dataFiles = {
  ForeverLens_Journal: ['Guides.lua', 'Loot.lua', 'Odds.lua', 'JournalTips.lua'],
  ForeverLens_BiS: ['BestData.lua', 'BiSTips.lua', 'TalentData.lua', 'GearCN.lua', 'GearTW.lua', 'GearEN.lua'],
}
const isData = (name) => Object.values(dataFiles).some((list) => list.includes(name))
/** Number and date of the guide data in a generated file. */
function dataOf(bytes) {
  const [, number, date] = /^-- Guide data ([1-9]\d{0,5}) · (\d{4}-\d\d-\d\d)\n/.exec(bytes.subarray(0, 80).toString()) ?? []
  return number && { number: Number(number), date }
}
const folders = [
  ['ForeverLens', members],
  ['ForeverLens_Journal', subAddons.ForeverLens_Journal],
  ['ForeverLens_BiS', subAddons.ForeverLens_BiS],
]
// Two playtests already carried the number 1.5.1: one with a single folder, and one with three
// that had fewer files than now. Match their exact load order, not builds somebody has changed.
const playtests = [
  [
    'Locales', 'Core', 'Catalog', 'Guides', 'Loot', 'Odds', 'BestData', 'ItemTips',
    'TalentData', 'GearCN', 'GearTW', 'GearEN', 'Directory', 'Meter', 'Review', 'Sessions',
    'Sample', 'Theme', 'Copy', 'Widgets', 'Panel', 'Report', 'Ranking', 'PersonalMana',
    'Mana', 'Actions', 'Deaths', 'Glance', 'Drops', 'Tactics', 'Journal', 'Best',
    'Menus', 'Lab', 'Minimap', 'Controller',
  ],
  [
    'Locales', 'Core', 'Catalog', 'ManaGear', 'Directory', 'Meter', 'Review', 'Sessions',
    'Sample', 'Theme', 'Copy', 'Widgets', 'ItemCache', 'Panel', 'Report', 'Ranking',
    'PersonalMana', 'Mana', 'Actions', 'Deaths', 'Glance', 'Menus', 'Lab', 'Minimap',
    'Controller',
  ],
].map((names) => names.map((name) => name + '.lua').join('|'))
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
const isLink = (p) => !!stat(p)?.isSymbolicLink()
const sameEntry = (a, b) => !!a && !!b && a.dev === b.dev && a.ino === b.ino
// Finder leaves its own file behind in a folder that was emptied by hand.
function emptyDir(p) {
  try {
    return normalDir(p) && fs.readdirSync(p).every((name) => name === '.DS_Store')
  } catch {
    return false
  }
}
const vacant = (p) => !stat(p) || emptyDir(p)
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
function places(dir) {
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
  return { root, logs, int, addons, target: path.join(addons, 'ForeverLens') }
}
function layout(dir) {
  const game = places(dir)
  if (!game || !normalDir(game.root) || !client(game.root)) return
  // Logs is missing until the game has run once.
  for (const d of [game.logs, game.int, game.addons]) if (stat(d) && !normalDir(d)) return
  return game
}
// Nothing is read or written behind a link. The player learns which folder is one.
function behindLink(dir) {
  const game = places(dir)
  const found = game && [game.root, game.logs, game.int, game.addons].find(isLink)
  return found ? { ...absent, link: path.basename(found) } : absent
}
// Only the nine 512 × 512 portraits need a full MiB of pixels plus the TGA header.
function memberLimit(name) {
  if (name.endsWith('.toc')) return 65536
  if (isData(name)) return 2 * 1024 * 1024
  return /^Hero[1-9]\.tga$/.test(name) ? 18 + 512 * 512 * 4 : 1024 * 1024
}
function readFolder(dir, name, list, expectedVersion, data) {
  if (!normalDir(dir)) throw Error('无法读取插件包 / Addon bundle missing.')
  const entries = list.map((fileName) => {
    const file = path.join(dir, fileName)
    const fileInfo = stat(file)
    if (!fileInfo?.isFile() || fileInfo.size > memberLimit(fileName) || !fileInfo.size)
      throw Error('插件文件不完整 / Incomplete addon.')
    return [fileName, data?.get(name + '/' + fileName) ?? fs.readFileSync(file)]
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
// A bundle is the folder of the main addon that comes with the program. With newer guide data in use
// it is `{ root, data }`, and `data` holds the bytes of the generated files.
function readPayload(bundle) {
  const { root, data } = typeof bundle === 'string' ? { root: bundle } : bundle
  const core = readFolder(root, 'ForeverLens', members)
  const parent = path.dirname(root)
  const packages = [core]
  for (const [subName, list] of folders.slice(1)) {
    packages.push(readFolder(path.join(parent, subName), subName, list, core.version, data))
  }
  const allEntries = packages.flatMap((p) => p.entries.map(([f, bytes]) => [p.name + '/' + f, bytes]))
  const known = allEntries.find(([name]) => isData(path.basename(name)))
  return { entries: core.entries, allEntries, packages, version: core.version, data: dataOf(known[1]) }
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
  const manifest = path.join(coreTarget, 'ForeverLens.toc')
  let version = ''
  if (isLink(coreTarget)) return { state: 'different', version, link: 'ForeverLens' }
  // Without this file only a comparison tells which version the rest belongs to.
  if (normalDir(coreTarget) && stat(manifest)) {
    // Read the TOC once. Even an incomplete older addon can report its version.
    const toc = installedFile(coreTarget, 'ForeverLens.toc', '')
    if (toc.issue) return toc.issue
    const main = toc.bytes.toString('utf8')
    version = versionOf(main)
    if (!version) return { state: 'different', version, file: 'ForeverLens.toc' }
    const order = compareVersions(version, pkg.version)
    const playtest = version === '1.5.1' && forForever(main) && playtests.includes(tocFiles(main))
    if (order || playtest) return otherVersion(addonsDir, pkg, main, version, order)
  }
  const gaps = [], others = []
  for (const part of pkg.packages) {
    const dir = path.join(addonsDir, part.name)
    const label = (name) => (part.name === 'ForeverLens' ? name : part.name + '/' + name)
    if (vacant(dir)) {
      gaps.push(part.name)
      continue
    }
    if (isLink(dir)) return { state: 'different', version, link: part.name }
    const there = normalDir(dir) ? part.entries.filter(([name]) => stat(path.join(dir, name))) : []
    // A folder with none of the files is the player's own and only shares the name.
    if (!there.length) return { state: 'different', version, file: label(part.tocName) }
    for (const [name, expected] of there) {
      const { bytes, issue } = installedFile(dir, name, version)
      if (issue) return { ...issue, file: label(name) }
      if (bytes.equals(canonical(name, expected))) continue
      // Another number in front means other guide data, which can be replaced on their own.
      const data = isData(name) && dataOf(bytes)
      if (!data || data.number === pkg.data?.number) return { state: 'different', version, file: label(name) }
      others.push(data)
    }
    for (const entry of part.entries)
      if (!there.includes(entry)) gaps.push(part.name + '/' + entry[0])
  }
  // The window names the first one. A whole folder tells more than a file in another.
  gaps.sort((a, b) => a.includes('/') - b.includes('/'))
  if (others.length && !gaps.some((name) => name.split('/')[0] === 'ForeverLens')) {
    others.sort((a, b) => a.number - b.number)
    const newer = others.at(-1).number > pkg.data.number
    return {
      state: newer ? 'newer' : 'older', version, expectedVersion: version,
      data: newer ? others.at(-1) : others[0], expectedData: pkg.data,
    }
  }
  // What is there belongs to this version, so the rest can be added without replacing anything.
  return gaps.length ? { state: 'incomplete', version: pkg.version, gaps } : { state: 'current', version }
}
/** An older or newer main addon. Its companions decide whether all of it can move together. */
function otherVersion(addonsDir, pkg, main, version, order) {
  // Recognize a partial migration without treating a user's similarly named
  // directory, a junction or a newer companion as an old addon to move.
  const split = tocFiles(main).split('|').includes('ItemCache.lua')
  for (const part of pkg.packages.slice(1)) {
    const dir = path.join(addonsDir, part.name)
    const issue = { state: 'different', version, file: part.name + '/' + part.tocName }
    if (vacant(dir)) {
      if (order > 0 && split) return issue
      continue
    }
    if (isLink(dir)) return { state: 'different', version, link: part.name }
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
function status(dir, bundle) {
  try {
    const game = layout(dir)
    if (!game) return behindLink(dir)
    const pkg = readPayload(bundle)
    if (folders.every(([name]) => vacant(path.join(game.addons, name))))
      return { state: 'missing', version: pkg.version }
    return checkFiles(game.addons, pkg)
  } catch {
    return absent
  }
}
function install(dir, bundle) {
  const game = layout(dir)
  if (!game) throw Error('请先选游戏目录里的 _forever_ 文件夹 / Pick the _forever_ folder of the game first.')
  const payload = readPayload(bundle)
  if (payload.packages.some(({ name }) => !vacant(path.join(game.addons, name))))
    throw Error('已保留现有插件，未覆盖文件 / Existing addon preserved.')
  return fill(dir, bundle, game, payload)
}
/** Adds what an addon of this version has lost, a file or a whole folder. */
function repair(dir, bundle) {
  const game = layout(dir)
  if (!game || status(dir, bundle).state !== 'incomplete')
    throw Error('没有可修复的插件 / No addon to repair here.')
  return fill(dir, bundle, game, readPayload(bundle))
}
// Writes what is not there yet. A file that exists is never opened for writing.
function fill(dir, bundle, game, payload) {
  const targets = payload.packages.map((part) => {
    const target = path.join(game.addons, part.name)
    return { part, target, reused: !!stat(target), dirInfo: null }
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
        if (stat(dest)) continue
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
    // A repaired addon can still have older guide data, which the player updates separately.
    if (result.state !== 'current' && !result.data) throw Error()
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
// files changed by hand survive too. Settings live in WTF and are not touched. Other guide data,
// newer or older, replace the two folders that hold them, together or not at all.
function update(dir, bundle) {
  const game = layout(dir)
  const { state, version, data } = status(dir, bundle)
  if (!game || (state !== 'older' && !(state === 'newer' && data)))
    throw Error('没有可更新的插件 / No addon to update here.')
  const existing = folders
    .filter(([name]) => !data || name !== 'ForeverLens')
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
  const backup = existing[0].name + suffix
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
    return data
      ? { ...fill(dir, bundle, game, readPayload(bundle)), backup, updated: 'data' }
      : { ...install(dir, bundle), backup }
  } catch {
    restore()
    throw Error(
      '更新未完成，已恢复旧插件。请检查权限和磁盘空间 / Update failed and the old addon is back. Check permissions and disk space.',
    )
  }
}
/** What updates have moved out of AddOns: the folders and how much they hold. */
function replaced(dir) {
  const found = { folders: [], size: 0 }
  try {
    const { int } = layout(dir)
    for (const name of fs.readdirSync(int)) {
      const [, addon] = /^(ForeverLens(?:_Journal|_BiS)?)-\d+\.\d+\.\d+(?:-\d+)?$/.exec(name) ?? []
      const folder = path.join(int, name)
      // The name alone is not enough: a folder of the player's own can be called the same.
      if (!addon || !normalDir(folder)) continue
      const toc = installedFile(folder, addon + '.toc', '')
      if (toc.issue || !versionOf(toc.bytes.toString('utf8'))) continue
      const size = sizeOf(folder)
      found.folders.push(folder)
      found.size += size
    }
  } catch {
    // Without a game folder, or while it cannot be read, there is nothing to offer.
  }
  return found
}
function sizeOf(dir) {
  return fs.readdirSync(dir).reduce((sum, name) => {
    const entry = stat(path.join(dir, name))
    return sum + (entry?.isDirectory() ? sizeOf(path.join(dir, name)) : entry?.isFile() ? entry.size : 0)
  }, 0)
}
function openable(dir, bundle, action) {
  if (action === 'source') {
    readPayload(bundle)
    return bundle.root ?? bundle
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
module.exports = {
  status, install, repair, update, replaced, openable, members, subAddons, dataFiles, dataOf, folders, readPayload,
}
