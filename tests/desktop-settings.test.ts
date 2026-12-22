import test, { type TestContext } from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
const require = createRequire(import.meta.url)
const kit = require('../desktop/addon.cjs')
const {
  settings, options, keys, logsWithin, validKey, possibleDirectories, defaultKeys, staysOpen,
  keyLabel,
} = require('../desktop/preferences.cjs')
import { defaultShortcuts, shortcutChoices, shortcutLabel } from '../src/platform.ts'
const bundle = path.resolve('addon/ForeverLens')
function temp(t: TestContext) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'lens-addon-'))
  t.after(() => fs.rmSync(root, { recursive: true, force: true }))
  return root
}
function mock(root: string, flavor = '_forever_', mac = false) {
  const client = path.join(root, flavor),
    logs = path.join(client, 'Logs')
  fs.mkdirSync(logs, { recursive: true })
  // Windows ships a program file beside Logs, macOS an application folder.
  if (mac) fs.mkdirSync(path.join(client, 'World of Warcraft.app'))
  else fs.writeFileSync(path.join(client, 'Wow.exe'), 'TEST')
  return { client, logs, target: path.join(client, 'Interface', 'AddOns', 'ForeverLens') }
}

test('只识别本机无限服客户端，不向正式服、任意日志目录或链接目标写入', (t) => {
  const root = temp(t)
  const foreign = mock(root, '_retail_')
  const other = mock(root, 'elsewhere')
  const { client, logs } = mock(root)
  assert.equal(logsWithin(root), logs)
  assert.equal(logsWithin(client), logs)
  assert.equal(logsWithin(logs), logs)
  assert.throws(() => logsWithin(foreign.logs))
  assert.throws(() => logsWithin('relative'))
  assert.throws(() => logsWithin('\\\\server\\Logs'))
  for (const folder of [foreign.logs, other.logs, '', client, root]) {
    assert.equal(kit.status(folder, bundle).state, 'unavailable')
    assert.throws(() => kit.install(folder, bundle))
  }
  fs.symlinkSync(other.client, path.join(client, 'Interface'), 'junction')
  assert.equal(kit.status(logs, bundle).state, 'unavailable')
  assert.throws(() => kit.install(logs, bundle))
  assert.deepEqual(fs.readdirSync(other.client).sort(), ['Logs', 'Wow.exe'])
})

test('Mac 客户端以游戏程序包为标志，安装结果与 Windows 相同', (t) => {
  const root = temp(t)
  const { client, logs, target } = mock(root, '_forever_', true)
  const version = require('../package.json').addonVersion
  assert.equal(logsWithin(client), logs)
  assert.deepEqual(kit.status(logs, bundle), { state: 'missing', version })
  assert.deepEqual(kit.install(logs, bundle), { state: 'current', version })
  assert.deepEqual(fs.readdirSync(target).sort(), [...kit.members].sort())
  assert.deepEqual(fs.readdirSync(client).sort(), ['Interface', 'Logs', 'World of Warcraft.app'])
  // A file or a link carrying the program's name is not a game client.
  for (const [flavor, make] of [
    ['file', (p: string) => fs.writeFileSync(p, 'TEST')],
    ['link', (p: string) => fs.symlinkSync(path.join(client, 'World of Warcraft.app'), p, 'junction')],
  ] as const) {
    const other = path.join(root, flavor, '_forever_')
    fs.mkdirSync(path.join(other, 'Logs'), { recursive: true })
    make(path.join(other, 'World of Warcraft.app'))
    assert.equal(kit.status(path.join(other, 'Logs'), bundle).state, 'unavailable')
    assert.throws(() => kit.install(path.join(other, 'Logs'), bundle))
  }
  // Another game version on the same Mac stays out of reach.
  const retail = mock(root, '_retail_', true)
  assert.equal(kit.status(retail.logs, bundle).state, 'unavailable')
  assert.throws(() => logsWithin(retail.logs))
})

test('自动查找按系统列出候选目录', () => {
  const home = path.resolve(os.tmpdir(), 'someone')
  assert.deepEqual(possibleDirectories({ HOME: home }, 'darwin'), [
    path.join('/Applications', 'World of Warcraft', '_forever_', 'Logs'),
    path.join(home, 'Applications', 'World of Warcraft', '_forever_', 'Logs'),
  ])
  assert.equal(possibleDirectories({}, 'darwin').length, 1)
  const files = path.resolve(os.tmpdir(), 'Program Files')
  const listed = possibleDirectories({ ProgramFiles: files }, 'win32')
  assert.ok(listed.includes(path.join(files, 'World of Warcraft', '_forever_', 'Logs')))
  assert.ok(listed.every((p: string) => !p.includes('Applications')))
})

test('插件安装只写固定文件，检测版本与改动，永不覆盖用户的同名插件', (t) => {
  const { logs, target } = mock(temp(t))
  const version = require('../package.json').addonVersion
  assert.deepEqual(kit.status(logs, bundle), { state: 'missing', version })
  assert.deepEqual(kit.install(logs, bundle), { state: 'current', version })
  assert.equal(kit.openable(logs, bundle, 'target'), target)
  assert.equal(kit.openable(logs, bundle, 'source'), bundle)
  assert.throws(() => kit.openable(logs, bundle, '..'))
  assert.deepEqual(fs.readdirSync(target).sort(), [...kit.members].sort())
  for (const name of kit.members)
    assert.deepEqual(
      fs.readFileSync(path.join(target, name)),
      fs.readFileSync(path.join(bundle, name)),
    )
  const file = path.join(target, 'Core.lua')
  fs.writeFileSync(file, '-- my changes')
  assert.deepEqual(kit.status(logs, bundle), { state: 'different', version, file: 'Core.lua' })
  assert.throws(() => kit.install(logs, bundle))
  assert.equal(fs.readFileSync(file, 'utf8'), '-- my changes')
  fs.unlinkSync(file)
  assert.equal(kit.status(logs, bundle).state, 'different')
  const toc = path.join(target, 'ForeverLens.toc')
  fs.writeFileSync(toc, '## Version: 0.5.0\nCore.lua\nPanel.lua\n')
  assert.deepEqual(kit.status(logs, bundle), {
    state: 'older', version: '0.5.0', expectedVersion: version,
  })
  assert.throws(() => kit.install(logs, bundle))
  assert.ok(!fs.existsSync(file))
  assert.equal(fs.readFileSync(toc, 'utf8'), '## Version: 0.5.0\nCore.lua\nPanel.lua\n')
})

test('完整独立版与配套版均可用，逐个交叉替换四个差异文件时仅接受完整的一套', async (t) => {
  const { logs, target } = mock(temp(t))
  const { version } = kit.install(logs, bundle)
  const store: Map<string, string> = await require('../scripts/addon-locales.mjs').standaloneFiles()
  assert.deepEqual([...store.keys()].sort(), ['Controller.lua', 'Copy.lua', 'Core.lua', 'Locales.lua'])
  const variants = [...store].map(([name, body]) => {
    const file = path.join(target, name)
    const original = fs.readFileSync(file, 'utf8')
    assert.notEqual(original, body)
    return { file, original, body }
  })
  const all = (1 << variants.length) - 1
  for (let mask = 0; mask <= all; mask++) {
    variants.forEach(({ file, original, body }, i) =>
      fs.writeFileSync(file, mask & (1 << i) ? body : original),
    )
    if (mask === 0) assert.deepEqual(kit.status(logs, bundle), { state: 'current', version })
    else if (mask === all)
      assert.deepEqual(kit.status(logs, bundle), { state: 'current', version, edition: 'store' })
    else assert.deepEqual(kit.status(logs, bundle), { state: 'different', version, mixed: true })
  }
  assert.throws(() => kit.install(logs, bundle), /Existing addon preserved/)
  for (const { file, body } of variants) assert.equal(fs.readFileSync(file, 'utf8'), body)
})

test('独立版仅容许文本换行差异，仍检查原始内容、共用文件、图片及版本号', async (t) => {
  const { logs, target } = mock(temp(t))
  const { version } = kit.install(logs, bundle)
  const store: Map<string, string> = await require('../scripts/addon-locales.mjs').standaloneFiles()
  for (const [name, body] of store) fs.writeFileSync(path.join(target, name), body)
  for (const name of [...store.keys(), 'Meter.lua', 'ForeverLens.toc']) {
    const file = path.join(target, name)
    fs.writeFileSync(file, fs.readFileSync(file, 'utf8').replace(/\r?\n/g, '\r\n'))
  }
  const ok = { state: 'current', version, edition: 'store' }
  assert.deepEqual(kit.status(logs, bundle), ok)
  for (const name of [...store.keys(), 'Meter.lua', 'Mark.tga', 'NOTICE', 'ForeverLens.toc']) {
    const file = path.join(target, name)
    const original = fs.readFileSync(file)
    const changed = Buffer.from(original)
    changed[0] ^= 1
    fs.writeFileSync(file, changed)
    const issue = { state: 'different', version, file: name }
    assert.deepEqual(kit.status(logs, bundle), issue)
    fs.unlinkSync(file)
    assert.deepEqual(kit.status(logs, bundle), name.endsWith('.toc') ? { ...issue, version: '' } : issue)
    fs.writeFileSync(file, original)
  }
  assert.deepEqual(kit.status(logs, bundle), ok)
  const toc = path.join(target, 'ForeverLens.toc')
  fs.appendFileSync(toc, '\r\n## Version: ' + version + '\r\n')
  assert.deepEqual(kit.status(logs, bundle), { state: 'different', version: '', file: 'ForeverLens.toc' })
})

test('插件更新占用文件时保留目录，释放后可重新检测', (t) => {
  const { logs, target } = mock(temp(t))
  const { version } = kit.install(logs, bundle)
  const original = fs.readFileSync
  for (const file of ['ForeverLens.toc', 'Locales.lua']) {
    const locked = path.join(target, file)
    const read = t.mock.method(fs, 'readFileSync', (name: string) => {
      if (name === locked) throw Object.assign(new Error('busy'), { code: 'EBUSY' })
      return original(name)
    })
    assert.deepEqual(kit.status(logs, bundle), {
      state: 'different', version: file.endsWith('.toc') ? '' : version, file, unreadable: true,
    })
    assert.throws(() => kit.install(logs, bundle), /Existing addon preserved/)
    read.mock.restore()
    assert.deepEqual(kit.status(logs, bundle), { state: 'current', version })
  }
})

test('随附插件不完整或项目标志错误时中断，不创建半套插件', (t) => {
  const root = temp(t)
  const { logs, target } = mock(root)
  const pack = path.join(root, 'payload')
  fs.cpSync(bundle, pack, { recursive: true })
  fs.writeFileSync(path.join(pack, 'ForeverLens.toc'), '## Interface: 120000\n## Version: 0.1.0\n')
  assert.throws(() => kit.install(logs, pack))
  assert.equal(fs.existsSync(target), false)
  fs.unlinkSync(path.join(pack, 'Meter.lua'))
  assert.throws(() => kit.install(logs, pack))
  assert.equal(fs.existsSync(target), false)
})

// Every entry below a folder with its content, to show what did and did not move.
function contents(root: string): Record<string, string> {
  const found: Record<string, string> = {}
  for (const entry of fs.readdirSync(root, { withFileTypes: true })) {
    const file = path.join(root, entry.name)
    if (entry.isDirectory())
      for (const [name, text] of Object.entries(contents(file))) found[entry.name + '/' + name] = text
    else found[entry.name] = entry.isSymbolicLink() ? fs.readlinkSync(file) : fs.readFileSync(file, 'latin1')
  }
  return found
}
// Another version in the game folder: a file changed by hand, one of the player's
// own, another addon beside it and the settings the game keeps.
function installedVersion(t: TestContext, version = '0.9.9', store = false) {
  const game = mock(temp(t))
  kit.install(game.logs, bundle)
  const put = (name: string, text: string) => {
    fs.mkdirSync(path.dirname(path.join(game.client, name)), { recursive: true })
    fs.writeFileSync(path.join(game.client, name), text)
  }
  const addon = 'Interface/AddOns/ForeverLens/'
  put(addon + 'ForeverLens.toc', '## Version: ' + version + '\nCore.lua\n')
  put(addon + 'Core.lua', 'F.version = "' + version + '"\r\nF.store = ' + store + '\r\n-- my changes')
  put(addon + 'Mine/Mine.lua', '-- my own file')
  put('Interface/AddOns/Other/Other.toc', '## Version: 1.0.0')
  put('WTF/Account/TEST/SavedVariables/ForeverLens.lua', 'ForeverLensDB = {}')
  return { ...game, int: path.join(game.client, 'Interface') }
}

test('版本按数字比较：已装的更新时只说明，更旧时才可更新', (t) => {
  const pack = path.join(temp(t), 'payload')
  fs.cpSync(bundle, pack, { recursive: true })
  const { version } = kit.readPayload(bundle)
  for (const name of ['ForeverLens.toc', 'Core.lua']) {
    const file = path.join(pack, name)
    fs.writeFileSync(file, fs.readFileSync(file, 'utf8').replace(version, '1.10.0'))
  }
  assert.equal(kit.readPayload(pack).version, '1.10.0')
  for (const [installed, state] of [
    ['1.10.1', 'newer'], ['1.11.0', 'newer'], ['2.0.0', 'newer'],
    ['1.9.12', 'older'], ['1.2.0', 'older'], ['0.20.30', 'older'],
  ]) {
    const { client, logs } = installedVersion(t, installed)
    const before = contents(client)
    assert.deepEqual(kit.status(logs, pack), { state, version: installed, expectedVersion: '1.10.0' })
    assert.throws(() => kit.install(logs, pack), /Existing addon preserved/)
    if (state === 'newer') assert.throws(() => kit.update(logs, pack), /No addon to update/)
    assert.deepEqual(contents(client), before)
  }
})

test('更新时旧插件整个移出 AddOns，改过的文件、其他插件和游戏设置都不动', (t) => {
  const { client, logs, target, int } = installedVersion(t)
  const { version } = kit.readPayload(bundle)
  const before = contents(client)
  const old = contents(target)
  assert.deepEqual(kit.update(logs, bundle), { state: 'current', version, backup: 'ForeverLens-0.9.9' })
  assert.deepEqual(contents(path.join(int, 'ForeverLens-0.9.9')), old)
  assert.deepEqual(fs.readdirSync(target).sort(), [...kit.members].sort())
  assert.deepEqual(fs.readdirSync(int).sort(), ['AddOns', 'ForeverLens-0.9.9'])
  assert.deepEqual(fs.readdirSync(path.join(int, 'AddOns')).sort(), ['ForeverLens', 'Other'])
  const rest = (all: Record<string, string>) =>
    Object.fromEntries(Object.entries(all).filter(([name]) => !name.includes('/ForeverLens')))
  assert.deepEqual(rest(contents(client)), rest(before))
  // Nothing is left to update. A second backup of the same version gets its own name.
  assert.throws(() => kit.update(logs, bundle), /No addon to update/)
  fs.writeFileSync(path.join(target, 'ForeverLens.toc'), '## Version: 0.9.9\n')
  assert.equal(kit.update(logs, bundle).backup, 'ForeverLens-0.9.9-2')
  assert.deepEqual(contents(path.join(int, 'ForeverLens-0.9.9')), old)
})

test('更新中途失败时旧插件原样回到 AddOns，之后可以重试', (t) => {
  const { client, logs, int } = installedVersion(t)
  const before = contents(client)
  const { writeFileSync, renameSync } = fs
  function fillDisk(after: number) {
    return t.mock.method(fs, 'writeFileSync', (fd: number, data: Buffer) => {
      if (after--) return writeFileSync(fd, data)
      fs.writeSync(fd, data.subarray(0, 5))
      throw Error('simulated disk full')
    })
  }
  for (const files of [0, 12, kit.members.length - 1]) {
    const full = fillDisk(files)
    assert.throws(() => kit.update(logs, bundle), /已恢复旧插件.*old addon is back/)
    full.mock.restore()
    assert.deepEqual(contents(client), before)
    assert.equal(kit.status(logs, bundle).state, 'older')
  }
  // An incomplete bundle is noticed before anything moves.
  const pack = path.join(temp(t), 'payload')
  fs.cpSync(bundle, pack, { recursive: true })
  fs.unlinkSync(path.join(pack, 'Meter.lua'))
  assert.throws(() => kit.update(logs, pack))
  assert.deepEqual(contents(client), before)
  // If even the way back is blocked, the message names the folder.
  const full = fillDisk(3)
  let moves = 0
  const blocked = t.mock.method(fs, 'renameSync', (from: string, to: string) => {
    if (moves++) throw Object.assign(Error('busy'), { code: 'EPERM' })
    renameSync(from, to)
  })
  assert.throws(() => kit.update(logs, bundle), /Interface.ForeverLens-0\.9\.9 移回 AddOns/)
  full.mock.restore()
  blocked.mock.restore()
  const old = Object.fromEntries(Object.entries(before)
    .map(([name, text]) => [name.replace('AddOns/ForeverLens/', 'ForeverLens-0.9.9/'), text]))
  assert.deepEqual(contents(client), old)
  fs.renameSync(path.join(int, 'ForeverLens-0.9.9'), path.join(int, 'AddOns', 'ForeverLens'))
  assert.equal(kit.update(logs, bundle).state, 'current')
})

test('插件文件夹被占用时不改动任何文件，提示退出游戏', (t) => {
  const { client, logs } = installedVersion(t)
  const before = contents(client)
  for (const code of ['EBUSY', 'EPERM', 'EACCES']) {
    const busy = t.mock.method(fs, 'renameSync', () => {
      throw Object.assign(Error('in use'), { code })
    })
    assert.throws(() => kit.update(logs, bundle), /请退出游戏后重试.*Close the game/)
    busy.mock.restore()
    assert.deepEqual(contents(client), before)
  }
  assert.equal(kit.update(logs, bundle).state, 'current')
})

test('ForeverLens 或 AddOns 是链接时不更新也不安装，链接指向的文件不动', (t) => {
  const real = installedVersion(t)
  const before = contents(real.client)
  const linked = mock(temp(t))
  fs.mkdirSync(path.dirname(linked.target), { recursive: true })
  fs.symlinkSync(real.target, linked.target, 'junction')
  assert.deepEqual(kit.status(linked.logs, bundle), { state: 'different', version: '' })
  const parent = mock(temp(t))
  fs.mkdirSync(path.join(parent.client, 'Interface'))
  fs.symlinkSync(path.dirname(real.target), path.dirname(parent.target), 'junction')
  assert.equal(kit.status(parent.logs, bundle).state, 'unavailable')
  // An empty folder behind a link is not ours to fill either.
  const hollow = mock(temp(t))
  const empty = path.join(temp(t), 'empty')
  fs.mkdirSync(empty)
  fs.mkdirSync(path.dirname(hollow.target), { recursive: true })
  fs.symlinkSync(empty, hollow.target, 'junction')
  assert.deepEqual(kit.status(hollow.logs, bundle), { state: 'different', version: '' })
  for (const { client, logs } of [linked, parent, hollow]) {
    const links = contents(client)
    assert.throws(() => kit.update(logs, bundle), /No addon to update/)
    assert.throws(() => kit.install(logs, bundle))
    assert.deepEqual(contents(client), links)
  }
  assert.deepEqual(contents(real.client), before)
  assert.deepEqual(fs.readdirSync(empty), [])
  const retail = mock(temp(t), '_retail_')
  assert.throws(() => kit.update(retail.logs, bundle), /No addon to update/)
})

test('旧的独立版由原插件网站更新，桌面端不动它', (t) => {
  const { client, logs } = installedVersion(t, '0.9.9', true)
  const before = contents(client)
  assert.deepEqual(kit.status(logs, bundle), {
    state: 'older', version: '0.9.9', expectedVersion: kit.readPayload(bundle).version, edition: 'store',
  })
  assert.throws(() => kit.update(logs, bundle), /No addon to update/)
  assert.deepEqual(contents(client), before)
})

test('空的 ForeverLens 文件夹可以直接安装，失败时留下空文件夹', (t) => {
  const { version } = kit.readPayload(bundle)
  for (const leftover of [[], ['.DS_Store']]) {
    const { logs, target } = mock(temp(t))
    fs.mkdirSync(target, { recursive: true })
    for (const name of leftover) fs.writeFileSync(path.join(target, name), 'Finder')
    const empty = contents(target)
    assert.deepEqual(kit.status(logs, bundle), { state: 'missing', version })
    const full = t.mock.method(fs, 'writeFileSync', () => {
      throw Error('simulated disk full')
    })
    assert.throws(() => kit.install(logs, bundle), /安装未完成/)
    full.mock.restore()
    assert.deepEqual(contents(target), empty)
    assert.deepEqual(kit.install(logs, bundle), { state: 'current', version })
    assert.deepEqual(fs.readdirSync(target).sort(), [...kit.members, ...leftover].sort())
  }
  const { logs, target } = mock(temp(t))
  fs.mkdirSync(target, { recursive: true })
  fs.writeFileSync(path.join(target, 'notes.txt'), 'mine')
  assert.equal(kit.status(logs, bundle).state, 'different')
  assert.throws(() => kit.install(logs, bundle), /Existing addon preserved/)
  assert.deepEqual(contents(target), { 'notes.txt': 'mine' })
})

test('设置只接受明确字段，快捷键可关闭，冲突或无效组合不会覆盖另一个动作', (t) => {
  const root = temp(t)
  const s = settings(root, true, 'win32'),
    cfg = s.get()
  assert.ok(!cfg.enabled && !cfg.autoPop && !cfg.tray && cfg.follow && cfg.pinned)
  assert.deepEqual(options(cfg, { directory: 'any', running: true, locale: 'xx' }, 'win32'), cfg)
  assert.throws(() => options(cfg, { mainKey: cfg.briefKey }, 'win32'))
  for (const candidate of [
    'F8', 'Control+P', 'Control+Alt+F12', 'Ctrl+Alt+F2', 'Control+Shift+F0', 'Command+Alt+0',
  ])
    assert.equal(validKey(candidate, 'win32'), false)
  const owned = new Map<string, string>()
  const api = {
    isRegistered: (key: string) => owned.has(key),
    unregister: (key: string) => owned.delete(key),
    register: (key: string, action: string) => {
      if (key === 'Control+Shift+F10') return false
      owned.set(key, action)
      return true
    },
  }
  const callbacks = { mainKey: 'main', briefKey: 'brief' }
  assert.deepEqual(keys(api, undefined, cfg, callbacks), { mainOK: false, briefOK: true })
  const next = options(
    cfg,
    { mainKey: cfg.briefKey, briefKey: '', pinned: false, autoPop: true },
    'win32',
  )
  assert.deepEqual(keys(api, cfg, next, callbacks), { mainOK: true, briefOK: true })
  assert.equal(owned.get(cfg.briefKey), 'main')
  assert.equal(owned.size, 1)
  s.save(next)
  assert.deepEqual(settings(root, true, 'win32').get(), next)
  fs.writeFileSync(path.join(root, 'desktop-v5.json'), '{')
  assert.deepEqual(settings(root, true, 'win32').get(), cfg)
})

test('Mac 的全局快捷键用 ⌘ 和 ⌥ 配数字键，界面列出的选项主进程都接受', (t) => {
  const cfg = settings(temp(t), true, 'darwin').get()
  assert.deepEqual(
    { mainKey: cfg.mainKey, briefKey: cfg.briefKey },
    { mainKey: 'Command+Alt+0', briefKey: 'Command+Alt+9' },
  )
  assert.deepEqual(defaultKeys('win32'), { mainKey: 'Control+Shift+F10', briefKey: 'Control+Shift+F9' })
  for (const apple of [true, false]) {
    const platform = apple ? 'darwin' : 'win32'
    const choices = shortcutChoices(apple)
    assert.equal(new Set(choices).size, choices.length)
    assert.equal(choices.length, apple ? 63 : 33)
    for (const key of choices) {
      assert.equal(validKey(key, platform), true, key)
      assert.equal(shortcutLabel(key, apple), keyLabel(key, platform))
    }
    assert.deepEqual(defaultShortcuts(apple), defaultKeys(platform))
    for (const key of Object.values(defaultKeys(platform) as Record<string, string>))
      assert.ok(choices.includes(key))
    assert.equal(validKey('', platform), true)
  }
  // Each system refuses the other's own combinations.
  assert.equal(validKey('Control+Shift+F10', 'darwin'), false)
  assert.equal(validKey('Command+Alt+0', 'win32'), false)
  for (const candidate of ['Command+0', 'Command+Shift+3', 'Command+Alt+A', 'Alt+9', 'Command+Alt+F12'])
    assert.equal(validKey(candidate, 'darwin'), false)
  assert.equal(options(cfg, { briefKey: 'Control+Alt+5' }, 'darwin').briefKey, 'Control+Alt+5')
  assert.throws(() => options(cfg, { briefKey: 'Control+Shift+F9' }, 'darwin'), /Invalid shortcut/)
  assert.equal(keyLabel('Command+Alt+0', 'darwin'), '⌥⌘0')
  assert.equal(keyLabel('Control+Command+F5', 'darwin'), '⌃⌘F5')
  assert.equal(keyLabel('Control+Shift+F10', 'win32'), 'Ctrl+Shift+F10')
})

test('关闭主窗口：Mac 留在程序坞，Windows 只在选择托盘时保留', () => {
  assert.equal(staysOpen({ platform: 'darwin', testing: false, tray: false, hasTray: false }), true)
  assert.equal(staysOpen({ platform: 'darwin', testing: true, tray: false, hasTray: false }), false)
  assert.equal(staysOpen({ platform: 'win32', testing: false, tray: true, hasTray: true }), true)
  assert.equal(staysOpen({ platform: 'win32', testing: false, tray: true, hasTray: false }), false)
  assert.equal(staysOpen({ platform: 'win32', testing: false, tray: false, hasTray: true }), false)
})
