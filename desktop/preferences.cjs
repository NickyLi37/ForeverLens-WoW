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
function detectDirectory(candidates = possibleDirectories()) {
  for (const candidate of candidates) {
    try {
      if (
        fs.lstatSync(path.dirname(candidate), { throwIfNoEntry: false })?.isDirectory() &&
        fs.lstatSync(candidate, { throwIfNoEntry: false })?.isDirectory()
      ) return candidate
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
function logsWithin(folder) {
  if (!isLocal(folder)) throw Error('请选择本机日志目录 / Choose a local Logs folder.')
  for (const p of [path.join(folder, '_forever_', 'Logs'), path.join(folder, 'Logs'), folder]) {
    if (isOtherClient(p) || !fs.lstatSync(p, { throwIfNoEntry: false })?.isDirectory()) continue
    const name = path.basename(p)
    if (
      name.toLowerCase() === 'logs' ||
      fs.readdirSync(p).some((x) => /^WoWCombatLog(?:-\d{6}_\d{6})?\.txt$/i.test(x))
    )
      return path.resolve(p)
  }
  throw Error('请选择无限服 Logs 文件夹 / Select Forever Logs.')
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
function options(prev, patch, platform = process.platform) {
  if (!patch || typeof patch !== 'object' || Array.isArray(patch))
    throw Error('无效设置 / Invalid preferences.')
  const next = { ...prev }
  for (const value of ['enabled', 'autoPop', 'follow', 'tray', 'pinned']) {
    if (typeof patch[value] === 'boolean') next[value] = patch[value]
  }
  for (const key of ['briefKey', 'mainKey'])
    if (Object.hasOwn(patch, key)) {
      if (!validKey(patch[key], platform)) throw Error('无效快捷键 / Invalid shortcut.')
      next[key] = patch[key]
    }
  if (next.mainKey && next.mainKey === next.briefKey)
    throw Error('主窗口和小窗需要不同快捷键 / Choose two distinct shortcuts.')
  if (['en', 'zh-CN', 'zh-TW'].includes(patch.locale)) next.locale = patch.locale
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
function settings(dir, testing, platform = process.platform) {
  const file = path.join(dir, 'desktop-v5.json')
  const defaults = {
    directory: '',
    enabled: false,
    autoPop: false,
    follow: true,
    tray: false,
    pinned: true,
    locale: 'zh-CN',
    ...defaultKeys(platform),
  }
  let value = { ...defaults }
  try {
    const info = fs.lstatSync(file, { throwIfNoEntry: false })
    if (!info && !testing) {
      value.directory = detectDirectory()
      value.enabled = !!value.directory
    } else if (info?.isFile() && info.size <= 256 * 1024) {
      const prev = JSON.parse(fs.readFileSync(file, 'utf8'))
      // A malformed shortcut must not discard a user's pause, directory,
      // locale or other unrelated preferences.
      if (prev && typeof prev === 'object' && !Array.isArray(prev)) {
        const { mainKey, briefKey, directory, ...rest } = prev
        value = options(defaults, rest, platform)
        if (isLocal(directory) && !isOtherClient(path.resolve(directory)))
          value.directory = path.resolve(directory)
        else value.enabled = false
        const main = validKey(mainKey, platform) ? mainKey : defaults.mainKey
        const brief = validKey(briefKey, platform) ? briefKey : defaults.briefKey
        if (!main || main !== brief) Object.assign(value, { mainKey: main, briefKey: brief })
      }
    }
  } catch {
    // Never silently watch a different installation after a failed restore.
  }
  return {
    get: () => ({ ...value }),
    save(next) {
      writePrivateFile(file, JSON.stringify(next))
      value = { ...next }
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
  keys, options, settings, possibleDirectories, detectDirectory, logsWithin, validKey, writePrivateFile,
  defaultKeys, staysOpen, keyLabel,
}
