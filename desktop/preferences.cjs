const fs = require('node:fs')
const path = require('node:path')
const { randomUUID } = require('node:crypto')
function possibleDirectories(env = process.env, platform = process.platform) {
  // Battle.net installs to Applications on macOS, for everyone or for one user.
  const parents =
    platform === 'darwin'
      ? ['/Applications', env.HOME && path.join(env.HOME, 'Applications')]
      : [
          env['ProgramFiles(x86)'],
          env.ProgramFiles,
          'C:\\Program Files (x86)',
          'D:\\Games',
          'D:\\',
        ]
  return [
    ...new Set(
      parents
        .filter(isLocal)
        .map((root) => path.join(root, 'World of Warcraft', '_forever_', 'Logs')),
    ),
  ]
}
const stat = (p) => fs.lstatSync(p, { throwIfNoEntry: false })
function hasGame(root) {
  try {
    return (
      !!stat(path.join(root, 'Wow.exe'))?.isFile() ||
      !!stat(path.join(root, 'World of Warcraft.app'))?.isDirectory()
    )
  } catch {
    // An inaccessible drive should not prevent trying the next installation.
    return false
  }
}
// The game makes its Logs folder at the first start, so a client without one is fine.
const beforeFirstStart = (logs) => hasGame(path.dirname(logs)) && !stat(logs)
// Battle.net lists its installed games here.
const installRecord = (env = process.env, platform = process.platform) =>
  platform === 'darwin'
    ? path.join('/Users', 'Shared', 'Battle.net', 'Agent', 'product.db')
    : path.join(env.ProgramData || 'C:\\ProgramData', 'Battle.net', 'Agent', 'product.db')
/** Forever clients at the install paths in Battle.net's list. Nothing else is taken from it. */
function installedDirectories(file = installRecord()) {
  const found = new Set()
  try {
    const info = stat(file)
    if (!info?.isFile() || info.size > 1024 * 1024) return []
    const bytes = fs.readFileSync(file)
    // A path is stored as the byte 10, its length in one or two bytes, and the text.
    for (let at = bytes.indexOf(10); at >= 0; at = bytes.indexOf(10, at + 1)) {
      const long = bytes[at + 1] > 127
      const size = long ? (bytes[at + 1] & 127) + bytes[at + 2] * 128 : bytes[at + 1]
      const from = at + (long ? 3 : 2)
      if (!(size <= 1024) || from + size > bytes.length) continue
      const root = bytes.toString('utf8', from, from + size)
      if (!isLocal(root) || /[\0-\x1f]/.test(root)) continue
      if (hasGame(path.join(root, '_forever_'))) found.add(path.join(root, '_forever_', 'Logs'))
    }
  } catch {
    // Without a readable list the usual places are tried.
  }
  return [...found]
}
function detectDirectory(candidates = [...installedDirectories(), ...possibleDirectories()]) {
  // A client that has been played comes before one that was only installed.
  for (const fits of [(logs) => stat(logs)?.isDirectory(), beforeFirstStart])
    for (const candidate of candidates) {
      try {
        if (stat(path.dirname(candidate))?.isDirectory() && fits(candidate)) return candidate
      } catch {
        // An inaccessible drive should not prevent trying the next installation.
      }
    }
  return ''
}
function isLocal(value) {
  return (
    typeof value === 'string' &&
    value.length <= 32760 &&
    path.isAbsolute(value) &&
    !value.includes('\0') &&
    !/^[\\/]{2}/.test(value)
  )
}
function isOtherClient(p) {
  const client = path.basename(path.dirname(p))
  return /^_(?:retail|classic(?:_[a-z]+)*|ptr|beta|xptr)_$/i.test(client)
}
const logFile = /^WoWCombatLog(?:-(\d{4})(\d{2})_(\d{6}))?\.txt$/i
/** The newest logs of the folder in the order the follower uses: names, sizes and times only. A
 * log is as old as the time in its name. The date of the file counts where there is none. */
async function recentLogs(dir, limit = 6) {
  if (!dir) return []
  const list = []
  const entries = await fs.promises.readdir(dir, { withFileTypes: true }).catch(() => [])
  for (const entry of entries) {
    const name = entry.isFile() && logFile.exec(entry.name)
    if (!name) continue
    const info = await fs.promises.lstat(path.join(dir, entry.name)).catch(() => null)
    if (!info?.isFile()) continue
    const { mtimeMs: changed } = info
    const dated = new Date(changed - new Date(changed).getTimezoneOffset() * 60000)
    const started = name[1]
      ? '20' + name[2] + name[1] + name[3]
      : dated.toISOString().replace(/\D/g, '').slice(0, 14)
    list.push({ file: entry.name, size: info.size, changed, started })
  }
  return list
    .sort((a, b) =>
      b.started.localeCompare(a.started) || b.changed - a.changed || b.file.localeCompare(a.file))
    .slice(0, limit)
    .map(({ file, size, changed }) => ({ file, size, changed }))
}
function logsWithin(folder) {
  if (!isLocal(folder)) throw Error('请选择本机的日志文件夹 / Choose a local Logs folder.')
  let linked = false
  for (const p of [path.join(folder, '_forever_', 'Logs'), path.join(folder, 'Logs'), folder]) {
    // Beside _forever_ there may be a Logs folder that an older client has left.
    if (path.basename(path.dirname(p)).toLowerCase() === '_forever_' && beforeFirstStart(p))
      return path.resolve(p)
    if (isOtherClient(p)) continue
    const named = path.basename(p).toLowerCase() === 'logs'
    const entry = stat(p)
    linked ||= named && !!entry?.isSymbolicLink()
    if (entry?.isDirectory() && (named || fs.readdirSync(p).some((x) => logFile.test(x))))
      return path.resolve(p)
  }
  if (linked)
    throw Error(
      'Logs 是指向别处的链接，无限战纪不读链接。请直接选它指向的那个文件夹。 / ' +
        'Logs is a link, which ForeverLens does not follow. Pick the folder it points to.',
    )
  throw Error('这里没有无限服，请选游戏目录里的 _forever_ 文件夹。 / Forever is not here. Pick the _forever_ folder of the game.')
}
// A Mac keyboard's F row adjusts brightness and volume unless the user changes
// that, so macOS gets digit shortcuts with Command or Option and its own defaults.
const shortcuts = {
  win32: {
    keys: { mainKey: 'Control+Shift+F10', briefKey: 'Control+Shift+F9' },
    valid: /^(?:Control\+Shift|Control\+Alt|Alt\+Shift)\+F(?:[1-9]|1[01])$/,
  },
  darwin: {
    keys: { mainKey: 'Command+Alt+0', briefKey: 'Command+Alt+9' },
    valid: /^(?:Command\+Alt|Control\+Alt|Control\+Command)\+(?:[0-9]|F(?:[1-9]|1[01]))$/,
  },
}
const keyboard = (platform) => shortcuts[platform === 'darwin' ? 'darwin' : 'win32']
const defaultKeys = (platform = process.platform) => ({ ...keyboard(platform).keys })
const validKey = (k, platform = process.platform) =>
  typeof k === 'string' && (k === '' || keyboard(platform).valid.test(k))
// Shortcuts read the way the keys are printed: Ctrl+Shift+F10 on Windows, ⌥⌘0 on a Mac.
const glyphs = [['Control', '⌃'], ['Alt', '⌥'], ['Shift', '⇧'], ['Command', '⌘']]
function keyLabel(key, platform = process.platform) {
  if (platform !== 'darwin') return key.replace('Control', 'Ctrl')
  const parts = key.split('+')
  return glyphs.filter(([name]) => parts.includes(name)).map((pair) => pair[1]).join('') + parts.at(-1)
}
// macOS keeps a closed window's program in the Dock, so closing only hides the
// window there. Elsewhere that takes the tray, which is the user's choice.
const staysOpen = ({ platform = process.platform, testing, tray, hasTray }) =>
  platform === 'darwin' ? !testing : !!(tray && hasTray)
const textSizes = [1, 1.1, 1.25]
/** When the quick review opens by itself: after every boss pull, only after a wipe, or never. */
const pops = ['all', 'wipe', 'off']
function options(prev, patch, platform = process.platform) {
  if (!patch || typeof patch !== 'object' || Array.isArray(patch))
    throw Error('无效设置 / Invalid preferences.')
  const next = { ...prev }
  for (const value of ['enabled', 'follow', 'tray', 'pinned']) {
    if (typeof patch[value] === 'boolean') next[value] = patch[value]
  }
  if (pops.includes(patch.pop)) next.pop = patch.pop
  for (const key of ['briefKey', 'mainKey'])
    if (Object.hasOwn(patch, key)) {
      if (!validKey(patch[key], platform)) throw Error('无效快捷键 / Invalid shortcut.')
      next[key] = patch[key]
    }
  if (next.mainKey && next.mainKey === next.briefKey)
    throw Error('主窗口和小窗需要不同快捷键 / Choose two distinct shortcuts.')
  if (['en', 'zh-CN', 'zh-TW'].includes(patch.locale)) next.locale = patch.locale
  if (textSizes.includes(patch.textSize)) next.textSize = patch.textSize
  return next
}
// The old file stays usable until its replacement has been fully written.
// Never reuse another session's temp file, even after an interrupted save.
function writePrivateFile(file, bytes) {
  fs.mkdirSync(path.dirname(file), { recursive: true })
  const staging = file + '.' + randomUUID() + '.tmp'
  const fd = fs.openSync(staging, 'wx', 0o600)
  try {
    try {
      fs.writeFileSync(fd, bytes)
      fs.fsyncSync(fd)
    } finally {
      fs.closeSync(fd)
    }
    fs.renameSync(staging, file)
  } catch (error) {
    try { fs.unlinkSync(staging) } catch {}
    throw error
  }
}
function settings(dir, testing, platform = process.platform, detect = detectDirectory) {
  const file = path.join(dir, 'desktop-v5.json')
  const defaults = {
    directory: '',
    enabled: false,
    pop: 'off',
    follow: true,
    tray: false,
    pinned: true,
    locale: 'zh-CN',
    textSize: 1,
    ...defaultKeys(platform),
  }
  let value = { ...defaults },
    // The name under which settings that could not be read are kept.
    kept = '',
    broken = false
  const find = () => {
    if (testing) return
    value.directory = detect()
    value.enabled = !!value.directory
  }
  function setAside() {
    const name = 'desktop-v5-' + new Date().toISOString().replace(/\D/g, '') + '.json'
    fs.renameSync(file, path.join(dir, name))
    broken = false
    kept = name
    // Without a folder in it the next start does not look for a game by itself either, and the
    // window still says what happened.
    writePrivateFile(file, JSON.stringify({ kept }))
  }
  try {
    const info = stat(file)
    if (!info) find()
    else {
      const prev = info.isFile() && info.size <= 256 * 1024 && JSON.parse(fs.readFileSync(file, 'utf8'))
      if (!prev || typeof prev !== 'object' || Array.isArray(prev)) throw Error()
      // A malformed shortcut must not discard a user's pause, directory,
      // locale or other unrelated preferences.
      const { mainKey, briefKey, directory, ...rest } = prev
      // Up to 1.6.1 there were two switches for this, one after every pull and one after wipes.
      if (rest.manaPop === true || rest.autoPop === true)
        rest.pop ??= rest.manaPop === true ? 'all' : 'wipe'
      value = options(defaults, rest, platform)
      if (isLocal(directory) && !isOtherClient(path.resolve(directory)))
        value.directory = path.resolve(directory)
      else {
        value.enabled = false
        // The game may have been installed since the last start.
        if (directory === '') find()
      }
      const main = validKey(mainKey, platform) ? mainKey : defaults.mainKey
      const brief = validKey(briefKey, platform) ? briefKey : defaults.briefKey
      if (!main || main !== brief) Object.assign(value, { mainKey: main, briefKey: brief })
      if (/^desktop-v5-\d+\.json$/.test(prev.kept) && stat(path.join(dir, prev.kept))) kept = prev.kept
    }
  } catch {
    // Never silently watch a different installation after a failed restore.
    broken = true
    try {
      setAside()
    } catch {
      // Another program still holds the file. The first change tries again.
    }
  }
  return {
    get: () => ({ ...value }),
    kept: () => kept,
    save(next) {
      if (broken) setAside()
      writePrivateFile(file, JSON.stringify(next))
      value = { ...next }
      kept = ''
    },
  }
}
function keys(api, prev, next, handlers) {
  const states = {}
  const names = ['mainKey', 'briefKey']
  for (const key of names) {
    if (prev?.[key] && prev[key] !== next[key] && api.isRegistered(prev[key]))
      api.unregister(prev[key])
  }
  for (const key of names) {
    const combo = next[key]
    try {
      states[key === 'mainKey' ? 'mainOK' : 'briefOK'] =
        !combo || api.isRegistered(combo) || api.register(combo, handlers[key])
    } catch {
      states[key === 'mainKey' ? 'mainOK' : 'briefOK'] = false
    }
  }
  return states
}
module.exports = {
  keys, options, settings, possibleDirectories, installedDirectories, detectDirectory, logsWithin,
  recentLogs, validKey, writePrivateFile, defaultKeys, staysOpen, keyLabel, textSizes,
}
