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
    state: 'different', version: '0.5.0', expectedVersion: version,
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
