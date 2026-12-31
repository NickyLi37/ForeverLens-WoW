import test, { type TestContext } from 'node:test'
import assert from 'node:assert/strict'
import { EventEmitter } from 'node:events'
import { createRequire } from 'node:module'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
const require = createRequire(import.meta.url)
const kit = require('../desktop/addon.cjs')
const {
  settings, options, keys, logsWithin, recentLogs, validKey, possibleDirectories,
  installedDirectories, detectDirectory, defaultKeys, staysOpen, keyLabel, textSizes,
} = require('../desktop/preferences.cjs')
const { zooming } = require('../desktop/zoom.cjs')
const { shows } = require('../desktop/page.cjs')
import {
  defaultShortcuts, shortcutChoices, shortcutLabel, textSizes as offered,
} from '../src/platform.ts'
import { LogFollower } from '../desktop/follower.ts'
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

test('最近日志按文件名里的时间排，只交出最新六份的文件名、大小和时间，顺序与跟读一致', async (t) => {
  const root = temp(t)
  assert.deepEqual(await recentLogs(''), [])
  assert.deepEqual(await recentLogs(path.join(root, 'none')), [])
  const log = (day: number, year = 26) =>
    'WoWCombatLog-01' + String(day).padStart(2, '0') + year + '_200000.txt'
  const write = (name: string, minutes: number) => {
    fs.writeFileSync(path.join(root, name), 'x'.repeat(minutes))
    fs.utimesSync(path.join(root, name), minutes * 60, minutes * 60)
  }
  for (let day = 1; day <= 8; day++) write(log(day), day)
  write('WoWCombatLog.txt', 9)
  write('notes.txt', 20)
  write(log(1) + '.bak', 21)
  fs.mkdirSync(path.join(root, log(20)))
  fs.symlinkSync(root, path.join(root, log(21)), 'junction')
  const files = async () => (await recentLogs(root)).map((x: { file: string }) => x.file)
  const followed = async () => (await new LogFollower(root).poll()).info.file
  assert.deepEqual(await files(), [log(8), log(7), log(6), log(5), log(4), log(3)])
  assert.deepEqual((await recentLogs(root))[0], { file: log(8), size: 8, changed: 8 * 60000 })
  // A copy or a backup gives an old log the date of today. It stays where it was.
  fs.utimesSync(path.join(root, log(1)), new Date(), new Date())
  assert.deepEqual([(await files())[0], await followed()], [log(8), log(8)])
  // Where the name says nothing, only the date is left.
  fs.utimesSync(path.join(root, 'WoWCombatLog.txt'), new Date(), new Date())
  assert.deepEqual([(await files())[0], await followed()], ['WoWCombatLog.txt', 'WoWCombatLog.txt'])
  write('WoWCombatLog.txt', 9)
  // Two logs with the same write time: the later start leads, also across New Year.
  write(log(3, 27), 9)
  assert.deepEqual([(await files())[0], await followed()], [log(3, 27), log(3, 27)])
  assert.equal((await recentLogs(root, Infinity)).length, 10)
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

test('战网的安装记录只用来取路径，要有无限服的游戏程序才算，否则回到固定位置', (t) => {
  const root = temp(t)
  // The list is a protocol buffer: a tag, the length, the content, one record per game.
  const field = (tag: number, content: Buffer | string) => {
    const body = Buffer.from(content)
    const size = body.length > 127 ? [(body.length & 127) | 128, body.length >> 7] : [body.length]
    return Buffer.concat([Buffer.from([tag, ...size]), body])
  }
  const game = (code: string, folder: string) =>
    field(10, Buffer.concat([
      field(10, code + '_uid'),
      field(18, code),
      field(26, Buffer.concat([field(10, folder), field(18, 'cn'), Buffer.from([32, 1])])),
      field(34, Buffer.concat([field(10, '_retail_'), field(50, 'path /elsewhere')])),
    ]))
  const file = path.join(root, 'product.db')
  const write = (...games: Buffer[]) => fs.writeFileSync(file, Buffer.concat(games))
  const at = (name: string, flavor = '_forever_', mac = false) => {
    const parent = path.join(root, name)
    const made = mock(parent, flavor, mac)
    return { ...made, parent }
  }
  const short = at('World of Warcraft', '_forever_', true)
  const long = at('d'.repeat(90) + path.sep + '魔兽世界'.repeat(12))
  const retail = at('retail only', '_retail_')
  assert.ok(Buffer.byteLength(long.parent) > 127)
  // A folder that was left behind without the program does not count.
  const empty = path.join(root, 'left over')
  fs.mkdirSync(path.join(empty, '_forever_', 'Logs'), { recursive: true })
  write(
    game('agent', path.join(root, 'agent')),
    game('hs', 'relative/path'),
    game('wow', '\\\\server\\World of Warcraft'),
    game('wow', retail.parent),
    game('wow_f', empty),
    game('wow_f', long.parent),
    game('wow_f', short.parent),
    game('wow_f', short.parent),
  )
  assert.deepEqual(installedDirectories(file), [long.logs, short.logs])
  assert.equal(detectDirectory(installedDirectories(file)), long.logs)
  // Before the first start there is no Logs folder. One that has been played comes first.
  fs.rmdirSync(long.logs)
  assert.equal(detectDirectory(installedDirectories(file)), short.logs)
  fs.rmdirSync(short.logs)
  assert.equal(detectDirectory(installedDirectories(file)), long.logs)
  fs.writeFileSync(long.logs, 'a file')
  assert.equal(detectDirectory(installedDirectories(file)), short.logs)
  assert.equal(detectDirectory([path.join(empty, '_forever_', 'Logs')]), path.join(empty, '_forever_', 'Logs'))
  fs.rmdirSync(path.join(empty, '_forever_', 'Logs'))
  assert.equal(detectDirectory([path.join(empty, '_forever_', 'Logs')]), '')
  // Cut short, far too large, a folder, or not there.
  write(game('wow_f', short.parent).subarray(0, 60))
  assert.deepEqual(installedDirectories(file), [])
  write(game('wow_f', short.parent), Buffer.alloc(1024 * 1024))
  assert.deepEqual(installedDirectories(file), [])
  assert.deepEqual(installedDirectories(root), [])
  assert.deepEqual(installedDirectories(path.join(root, 'none')), [])
})

test('没有 Logs 的无限服也能选，插件照样安装，不替游戏建日志文件夹', (t) => {
  const root = temp(t)
  const { client, logs, target } = mock(root)
  fs.rmdirSync(logs)
  assert.equal(logsWithin(root), logs)
  assert.equal(logsWithin(client), logs)
  // The Logs folder of an older client does not get in the way.
  fs.mkdirSync(path.join(root, 'Logs'))
  assert.equal(logsWithin(root), logs)
  assert.equal(logsWithin(path.join(root, 'Logs')), path.join(root, 'Logs'))
  assert.equal(kit.status(logs, bundle).state, 'missing')
  assert.equal(kit.install(logs, bundle).state, 'current')
  assert.ok(fs.existsSync(path.join(target, 'ForeverLens.toc')))
  assert.deepEqual(fs.readdirSync(client).sort(), ['Interface', 'Wow.exe'])
  // The saved choice survives a restart.
  const profile = temp(t)
  fs.writeFileSync(path.join(profile, 'desktop-v5.json'), JSON.stringify({ directory: logs, enabled: true }))
  const { directory, enabled } = settings(profile, true).get()
  assert.deepEqual([directory, enabled], [logs, true])
  // A file in its place, another client or no program at all stay out.
  fs.writeFileSync(logs, 'a file')
  assert.throws(() => logsWithin(client), /_forever_/)
  assert.equal(kit.status(logs, bundle).state, 'unavailable')
  const retail = mock(root, '_retail_')
  fs.rmdirSync(retail.logs)
  assert.throws(() => logsWithin(retail.client))
  fs.rmSync(logs)
  fs.rmSync(path.join(client, 'Wow.exe'))
  assert.throws(() => logsWithin(client))
})

test('还没有日志目录时每次启动都再找一次游戏，选过的目录和损坏的设置不动', (t) => {
  const { logs } = mock(temp(t))
  const profile = temp(t)
  const prefs = path.join(profile, 'desktop-v5.json')
  const detect = t.mock.fn(() => logs)
  const start = (saved?: object | string) => {
    if (saved) fs.writeFileSync(prefs, typeof saved === 'string' ? saved : JSON.stringify(saved))
    const { directory, enabled, locale } = settings(profile, false, 'win32', detect).get()
    return [directory, enabled, locale]
  }
  assert.deepEqual(start(), [logs, true, 'zh-CN'])
  assert.deepEqual(start({ directory: '', enabled: false, locale: 'en' }), [logs, true, 'en'])
  assert.equal(detect.mock.callCount(), 2)
  assert.deepEqual(start({ directory: logs, enabled: false }), [logs, false, 'zh-CN'])
  assert.deepEqual(start({ enabled: true }), ['', false, 'zh-CN'])
  assert.deepEqual(start('{'), ['', false, 'zh-CN'])
  assert.equal(detect.mock.callCount(), 2)
})

test('读不出的设置改名留下，说到重新设置为止，期间不自己去找游戏', (t) => {
  const { logs } = mock(temp(t))
  const good = JSON.stringify({ directory: logs, enabled: true, pop: 'all', locale: 'en' })
  const detect = t.mock.fn(() => logs)
  for (const damaged of [good.slice(0, -9), good + ' '.repeat(256 * 1024), 'null', '[]', '', 'a folder']) {
    const profile = temp(t)
    const file = path.join(profile, 'desktop-v5.json')
    if (damaged === 'a folder') fs.mkdirSync(file)
    else fs.writeFileSync(file, damaged)
    const open = () => settings(profile, false, 'win32', detect)
    const first = open()
    const name = first.kept()
    assert.match(name, /^desktop-v5-\d{17}\.json$/)
    if (damaged !== 'a folder') assert.equal(fs.readFileSync(path.join(profile, name), 'utf8'), damaged)
    const { directory, enabled, pop } = first.get()
    assert.deepEqual([directory, enabled, pop], ['', false, 'off'])
    // Nothing was set yet, so the next start says it again.
    const next = open()
    assert.deepEqual([next.kept(), next.get().directory], [name, ''])
    next.save({ ...next.get(), directory: logs, enabled: true })
    assert.equal(next.kept(), '')
    const last = open()
    assert.deepEqual([last.kept(), last.get().directory], ['', logs])
    assert.deepEqual(fs.readdirSync(profile).sort(), [name, 'desktop-v5.json'].sort())
  }
  assert.equal(detect.mock.callCount(), 0)
  // Good settings and a first start have nothing to tell.
  const profile = temp(t)
  assert.equal(settings(profile, false, 'win32', detect).kept(), '')
  fs.writeFileSync(path.join(profile, 'desktop-v5.json'), good)
  assert.equal(settings(profile, false, 'win32', detect).kept(), '')
})

test('坏掉的设置文件还被占用时先不动，也不会被新设置盖掉', (t) => {
  const profile = temp(t)
  const file = path.join(profile, 'desktop-v5.json')
  fs.writeFileSync(file, '{"directory"')
  const busy = t.mock.method(fs, 'renameSync', () => {
    throw Object.assign(Error('in use'), { code: 'EBUSY' })
  })
  const s = settings(profile, false, 'win32', () => '')
  assert.equal(s.kept(), '')
  assert.throws(() => s.save({ ...s.get(), locale: 'en' }), { code: 'EBUSY' })
  assert.deepEqual(fs.readdirSync(profile), ['desktop-v5.json'])
  assert.equal(fs.readFileSync(file, 'utf8'), '{"directory"')
  busy.mock.restore()
  s.save({ ...s.get(), locale: 'en' })
  const [damaged] = fs.readdirSync(profile).filter((x) => x !== 'desktop-v5.json')
  assert.equal(fs.readFileSync(path.join(profile, damaged), 'utf8'), '{"directory"')
  assert.equal(settings(profile, false, 'win32', () => '').get().locale, 'en')
})

test('选到的 Logs 是链接时让人直接选它指向的文件夹，那个文件夹确实选得了', (t) => {
  const { client, logs } = mock(temp(t))
  const elsewhere = path.join(temp(t), 'Logs')
  fs.renameSync(logs, elsewhere)
  fs.symlinkSync(elsewhere, logs, 'junction')
  for (const folder of [path.dirname(client), client, logs])
    assert.throws(() => logsWithin(folder), /链接.*选它指向的那个文件夹.* \/ .*link.*Pick the folder it points to/)
  assert.equal(detectDirectory([logs]), '')
  assert.equal(logsWithin(elsewhere), elsewhere)
  const renamed = path.join(path.dirname(elsewhere), 'My raids')
  fs.renameSync(elsewhere, renamed)
  fs.writeFileSync(path.join(renamed, 'WoWCombatLog.txt'), '')
  assert.equal(logsWithin(renamed), renamed)
  fs.unlinkSync(logs)
  assert.equal(logsWithin(client), logs)
  assert.throws(() => logsWithin(temp(t)), /这里没有无限服/)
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
  assert.equal(kit.status(logs, bundle).state, 'incomplete')
  const toc = path.join(target, 'ForeverLens.toc')
  fs.writeFileSync(toc, '## Version: 0.5.0\nCore.lua\nPanel.lua\n')
  assert.deepEqual(kit.status(logs, bundle), {
    state: 'older', version: '0.5.0', expectedVersion: version,
  })
  assert.throws(() => kit.install(logs, bundle))
  assert.ok(!fs.existsSync(file))
  assert.equal(fs.readFileSync(toc, 'utf8'), '## Version: 0.5.0\nCore.lua\nPanel.lua\n')
})

test('已装插件只容许文本换行差异，其余内容、图片及版本号逐个核对', (t) => {
  const { logs, target } = mock(temp(t))
  const ok = kit.install(logs, bundle)
  const { version } = ok
  const checked = ['Core.lua', 'Controller.lua', 'Copy.lua', 'Locales.lua', 'Meter.lua', 'Mark.tga', 'NOTICE', 'ForeverLens.toc']
  for (const name of checked.filter((file) => /lua|toc$/.test(file))) {
    const file = path.join(target, name)
    fs.writeFileSync(file, fs.readFileSync(file, 'utf8').replace(/\r?\n/g, '\r\n'))
  }
  assert.deepEqual(kit.status(logs, bundle), ok)
  for (const name of checked) {
    const file = path.join(target, name)
    const original = fs.readFileSync(file)
    const changed = Buffer.from(original)
    changed[0] ^= 1
    fs.writeFileSync(file, changed)
    assert.deepEqual(kit.status(logs, bundle), { state: 'different', version, file: name })
    fs.unlinkSync(file)
    assert.deepEqual(kit.status(logs, bundle), {
      state: 'incomplete', version, gaps: ['ForeverLens/' + name],
    })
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

function copyBundle(root: string) {
  const sourceParent = path.dirname(bundle)
  for (const name of ['ForeverLens', 'ForeverLens_Journal', 'ForeverLens_BiS'])
    fs.cpSync(path.join(sourceParent, name), path.join(root, name), { recursive: true })
  return path.join(root, 'ForeverLens')
}
test('随附插件不完整或项目标志错误时中断，不创建半套插件', (t) => {
  const root = temp(t)
  const { logs, target } = mock(root)
  const pack = copyBundle(path.join(root, 'payload'))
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
  // Older releases shipped a single folder; remove sub-addons to model upgrading from one.
  for (const sub of ['ForeverLens_Journal', 'ForeverLens_BiS'])
    fs.rmSync(path.join(game.client, 'Interface/AddOns', sub), { recursive: true, force: true })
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

test('职业立绘只为 TGA 头保留额外空间，其他文件仍按原有上限检查', (t) => {
  const pack = copyBundle(path.join(temp(t), 'payload'))
  const game = mock(temp(t))
  const { version } = kit.readPayload(pack)
  kit.install(game.logs, pack)
  const target = path.join(game.client, 'Interface/AddOns/ForeverLens')
  assert.deepEqual(kit.status(game.logs, pack), { state: 'current', version })
  for (const [name, extra] of [['Hero1.tga', 18], ['Spec1.tga', 0], ['Core.lua', 0]] as const) {
    const file = path.join(pack, name)
    for (const dir of [pack, target]) fs.truncateSync(path.join(dir, name), 1024 * 1024 + extra + 1)
    assert.throws(() => kit.readPayload(pack), /Incomplete addon/)
    fs.copyFileSync(path.join(bundle, name), file)
    assert.deepEqual(kit.status(game.logs, pack), { state: 'different', version, file: name })
    fs.copyFileSync(file, path.join(target, name))
  }
})

test('版本按数字比较：已装的更新时只说明，更旧时才可更新', (t) => {
  const pack = copyBundle(path.join(temp(t), 'payload'))
  const { version } = kit.readPayload(bundle)
  for (const rel of [
    'ForeverLens/ForeverLens.toc',
    'ForeverLens/Core.lua',
    'ForeverLens_Journal/ForeverLens_Journal.toc',
    'ForeverLens_BiS/ForeverLens_BiS.toc',
  ]) {
    const file = path.join(path.dirname(pack), rel)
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
  assert.deepEqual(
    fs.readdirSync(path.join(int, 'AddOns')).sort(),
    ['ForeverLens', 'ForeverLens_BiS', 'ForeverLens_Journal', 'Other'],
  )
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
  const pack = copyBundle(path.join(temp(t), 'payload'))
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
  assert.throws(() => kit.update(logs, bundle), /把 Interface.ForeverLens-0\.9\.9 移回 AddOns.*Move Interface/)
  full.mock.restore()
  blocked.mock.restore()
  const old = Object.fromEntries(Object.entries(before)
    .map(([name, text]) => [name.replace('AddOns/ForeverLens/', 'ForeverLens-0.9.9/'), text]))
  assert.deepEqual(contents(client), old)
  fs.renameSync(path.join(int, 'ForeverLens-0.9.9'), path.join(int, 'AddOns', 'ForeverLens'))
  assert.equal(kit.update(logs, bundle).state, 'current')
})

test('回滚遇占用时指出实际备份，不建议删除可能包含玩家文件的目录', (t) => {
  const { client, logs } = installedVersion(t)
  const before = contents(client)
  const { writeFileSync } = fs
  let left = 3
  t.mock.method(fs, 'writeFileSync', (fd: number, data: Buffer) => {
    if (!left--) throw Error('simulated disk full')
    writeFileSync(fd, data)
  })
  t.mock.method(fs, 'unlinkSync', () => {
    throw Object.assign(Error('in use'), { code: 'EBUSY' })
  })
  assert.throws(() => kit.update(logs, bundle), /先保留 AddOns.*再把 Interface.ForeverLens-0\.9\.9.*Keep any conflicting/)
  const after = contents(client)
  for (const [name, text] of Object.entries(before))
    assert.equal(after[name.replace('AddOns/ForeverLens/', 'ForeverLens-0.9.9/')], text, name)
})

// What the two playtests of 1.5.1 loaded, whatever the addon is made of today.
const playtests = {
  单目录: [
    'Locales', 'Core', 'Catalog', 'Guides', 'Loot', 'Odds', 'BestData', 'ItemTips', 'TalentData',
    'GearCN', 'GearTW', 'GearEN', 'Directory', 'Meter', 'Review', 'Sessions', 'Sample', 'Theme',
    'Copy', 'Widgets', 'Panel', 'Report', 'Ranking', 'PersonalMana', 'Mana', 'Actions', 'Deaths',
    'Glance', 'Drops', 'Tactics', 'Journal', 'Best', 'Menus', 'Lab', 'Minimap', 'Controller',
  ],
  三目录: [
    'Locales', 'Core', 'Catalog', 'ManaGear', 'Directory', 'Meter', 'Review', 'Sessions', 'Sample',
    'Theme', 'Copy', 'Widgets', 'ItemCache', 'Panel', 'Report', 'Ranking', 'PersonalMana', 'Mana',
    'Actions', 'Deaths', 'Glance', 'Menus', 'Lab', 'Minimap', 'Controller',
  ],
}
for (const [name, files] of Object.entries(playtests))
  test('版本号同为 1.5.1 的' + name + '测试版可以更新，自己加过文件的不算旧版', (t) => {
    const { client, target, logs, int } = installedVersion(t, '1.5.1')
    const { version } = kit.readPayload(bundle)
    const subs = name === '三目录' ? ['ForeverLens_Journal', 'ForeverLens_BiS'] : []
    for (const sub of subs) {
      const folder = path.join(path.dirname(target), sub)
      const manifest = path.join(folder, sub + '.toc')
      fs.cpSync(path.join(path.dirname(bundle), sub), folder, { recursive: true })
      fs.writeFileSync(manifest, fs.readFileSync(manifest, 'utf8').replace(/^## Version: .*/m, '## Version: 1.5.1'))
      fs.writeFileSync(path.join(folder, 'my.txt'), 'mine')
    }
    const toc = path.join(target, 'ForeverLens.toc')
    const old =
      '## Interface: 16001, 16002\n## AllowLoadGameType: camelot\n## Version: 1.5.1\n\n' +
      files.map((file) => file + '.lua\n').join('')
    if (version === '1.5.1')
      for (const own of [old + 'Mine.lua\n', old.replace('Core.lua\n', 'Core.lua\nMine.lua\n'), old.replace('Lab.lua\n', '')]) {
        fs.writeFileSync(toc, own)
        const before = contents(client)
        assert.equal(kit.status(logs, bundle).state, 'different')
        assert.throws(() => kit.update(logs, bundle), /No addon to update/)
        assert.deepEqual(contents(client), before)
      }
    fs.writeFileSync(toc, old)
    assert.deepEqual(kit.status(logs, bundle), { state: 'older', version: '1.5.1', expectedVersion: version })
    const before = contents(path.dirname(target))
    assert.equal(kit.update(logs, bundle).backup, 'ForeverLens-1.5.1')
    assert.deepEqual(kit.status(logs, bundle), { state: 'current', version })
    // Every folder is kept as it was, with what the player has put into it.
    assert.deepEqual(
      fs.readdirSync(int).sort(),
      ['AddOns', 'ForeverLens', ...subs].map((x) => (x === 'AddOns' ? x : x + '-1.5.1')).sort(),
    )
    for (const folder of ['ForeverLens', ...subs])
      for (const [file, text] of Object.entries(contents(path.join(int, folder + '-1.5.1'))))
        assert.equal(text, before[folder + '/' + file], file)
  })

test('部分安装、同名个人文件夹、目录链接和更高版本子插件不会被旧主插件带走', (t) => {
  const { client, target, logs } = installedVersion(t)
  const sub = 'ForeverLens_BiS'
  const dest = path.join(path.dirname(target), sub)
  const manifest = sub + '.toc'
  const toc = path.join(dest, manifest)
  const original = fs.readFileSync(path.join(path.dirname(bundle), sub, manifest), 'utf8')
  const version = kit.readPayload(bundle).version
  const protectedFolder = (why: object = { file: sub + '/' + manifest }) => {
    const before = contents(client)
    assert.deepEqual(kit.status(logs, bundle), { state: 'different', version: '0.9.9', ...why })
    assert.throws(() => kit.update(logs, bundle), /No addon to update/)
    assert.throws(() => kit.install(logs, bundle), /Existing addon preserved/)
    assert.deepEqual(contents(client), before)
  }
  const real = temp(t)
  fs.writeFileSync(path.join(real, 'mine.txt'), 'mine')
  fs.symlinkSync(real, dest, 'junction')
  protectedFolder({ link: sub })
  fs.unlinkSync(dest)
  assert.deepEqual(contents(real), { 'mine.txt': 'mine' })
  fs.mkdirSync(dest)
  fs.writeFileSync(path.join(dest, 'mine.txt'), 'mine')
  protectedFolder()
  for (const text of [
    original.replace('## Version: ' + version, '## Version: 999.0.0'),
    original.replace('## Dependencies: ForeverLens', '## Dependencies: Other'),
    original.replace('## LoadOnDemand: 1', '## LoadOnDemand: 0'),
  ]) {
    fs.writeFileSync(toc, text)
    protectedFolder()
  }
  fs.renameSync(target, path.join(client, 'safe'))
  assert.deepEqual(kit.status(logs, bundle), { state: 'different', version: '', file: sub + '/' + manifest })
  assert.equal(kit.openable(logs, bundle, 'target'), dest)
  assert.throws(() => kit.install(logs, bundle), /Existing addon preserved/)
})

test('三目录升级分步回滚，无法回滚的子插件明确指向备份且不覆盖新文件', (t) => {
  const { target, logs, int } = installedVersion(t)
  const addons = path.dirname(target)
  const first = path.join(addons, 'ForeverLens_Journal')
  const last = path.join(addons, 'ForeverLens_BiS')
  for (const sub of [first, last]) {
    fs.cpSync(path.join(path.dirname(bundle), path.basename(sub)), sub, { recursive: true })
    fs.writeFileSync(path.join(sub, 'my.txt'), 'user settings')
  }
  // Every backup uses one suffix, including when only a companion name was taken.
  const earlier = path.join(int, 'ForeverLens_BiS-0.9.9')
  fs.mkdirSync(earlier)
  fs.writeFileSync(path.join(earlier, 'marker'), 'earlier')
  const before = contents(int)
  const { renameSync, writeFileSync } = fs
  const busy = t.mock.method(fs, 'renameSync', (a: string, b: string) => {
    if (a === last) throw Error('busy')
    renameSync(a, b)
  })
  assert.throws(() => kit.update(logs, bundle), /Could not move/)
  busy.mock.restore()
  assert.deepEqual(contents(int), before)
  let writes = 0
  const full = t.mock.method(fs, 'writeFileSync', (fd: number, data: Buffer) => {
    if (++writes === kit.members.length + kit.subAddons.ForeverLens_Journal.length) throw Error('disk full')
    writeFileSync(fd, data)
  })
  assert.throws(() => kit.update(logs, bundle), /old addon is back/)
  full.mock.restore()
  assert.deepEqual(contents(int), before)
  const conflict = t.mock.method(fs, 'renameSync', (a: string, b: string) => {
    if (a === last) {
      fs.mkdirSync(first)
      fs.writeFileSync(path.join(first, 'new.txt'), 'external')
      throw Error('busy')
    }
    renameSync(a, b)
  })
  assert.throws(() => kit.update(logs, bundle), /Interface.ForeverLens_Journal-0\.9\.9-2 移回 AddOns/)
  conflict.mock.restore()
  assert.deepEqual(contents(first), { 'new.txt': 'external' })
  assert.equal(fs.readFileSync(path.join(int, 'ForeverLens_Journal-0.9.9-2', 'my.txt'), 'utf8'), 'user settings')
  assert.equal(fs.readFileSync(path.join(target, 'Mine/Mine.lua'), 'utf8'), '-- my own file')
  assert.deepEqual(contents(earlier), { marker: 'earlier' })
})

test('盘符大小写不同也认得自己的页面，别的文件和地址都不算', () => {
  const file = 'd:\\ForeverLens\\resources\\app.asar\\dist\\ForeverLens.html'
  const on = (drive: string) => 'file:///' + drive + ':/ForeverLens/resources/app.asar/dist/ForeverLens.html'
  const page = on('D')
  assert.ok(shows(page, file, true))
  assert.ok(shows(page, file.replace('d:', 'D:'), true))
  assert.ok(shows(page, '\\\\?\\' + file, true))
  for (const url of [
    page.replace('ForeverLens.html', 'Brief.html'), on('E'),
    'file://server/ForeverLens/resources/app.asar/dist/ForeverLens.html',
    'https://example.com/ForeverLens/resources/app.asar/dist/ForeverLens.html', 'about:blank', '', undefined,
  ])
    assert.equal(shows(url, file, true), false, String(url))
  const here = path.resolve('dist/Brief.html')
  assert.ok(shows(pathToFileURL(here).href, here))
})

test('插件文件夹被占用时不改动任何文件，提示退出游戏', (t) => {
  const { client, logs } = installedVersion(t)
  const before = contents(client)
  for (const code of ['EBUSY', 'EPERM', 'EACCES']) {
    const busy = t.mock.method(fs, 'renameSync', () => {
      throw Object.assign(Error('in use'), { code })
    })
    assert.throws(() => kit.update(logs, bundle), /退出游戏后重试.*写入权限.*Close the game.*may write/)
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
  assert.deepEqual(kit.status(linked.logs, bundle), { state: 'different', version: '', link: 'ForeverLens' })
  const parent = mock(temp(t))
  fs.mkdirSync(path.join(parent.client, 'Interface'))
  fs.symlinkSync(path.dirname(real.target), path.dirname(parent.target), 'junction')
  assert.deepEqual(kit.status(parent.logs, bundle), { state: 'unavailable', version: '', link: 'AddOns' })
  // An empty folder behind a link is not ours to fill either.
  const hollow = mock(temp(t))
  const empty = path.join(temp(t), 'empty')
  fs.mkdirSync(empty)
  fs.mkdirSync(path.dirname(hollow.target), { recursive: true })
  fs.symlinkSync(empty, hollow.target, 'junction')
  assert.deepEqual(kit.status(hollow.logs, bundle), { state: 'different', version: '', link: 'ForeverLens' })
  for (const { client, logs } of [linked, parent, hollow]) {
    const links = contents(client)
    assert.throws(() => kit.update(logs, bundle), /No addon to update/)
    assert.throws(() => kit.install(logs, bundle))
    assert.throws(() => kit.repair(logs, bundle), /No addon to repair/)
    assert.deepEqual(contents(client), links)
  }
  assert.deepEqual(contents(real.client), before)
  assert.deepEqual(fs.readdirSync(empty), [])
  const retail = mock(temp(t), '_retail_')
  assert.throws(() => kit.update(retail.logs, bundle), /No addon to update/)
})

// Versions before 1.1 came in two editions. Both are replaced by the one there is now.
test('从插件网站装的旧独立版也能直接更新', (t) => {
  const { logs, int } = installedVersion(t, '0.9.9', true)
  const { version } = kit.readPayload(bundle)
  assert.deepEqual(kit.status(logs, bundle), { state: 'older', version: '0.9.9', expectedVersion: version })
  assert.deepEqual(kit.update(logs, bundle), { state: 'current', version, backup: 'ForeverLens-0.9.9' })
  assert.match(fs.readFileSync(path.join(int, 'ForeverLens-0.9.9', 'Core.lua'), 'utf8'), /F\.store = true/)
})

test('同版本少了文件夹或文件时补齐，已有文件连修改时间都不变，补到一半失败就退回', (t) => {
  const { client, logs, target } = mock(temp(t))
  const current = kit.install(logs, bundle)
  const { version } = current
  const addons = path.dirname(target)
  fs.writeFileSync(path.join(target, 'mine.txt'), 'mine')
  const whole = contents(client)
  const past = new Date(2020, 1, 1)
  const age = () => {
    for (const name of Object.keys(contents(client))) fs.utimesSync(path.join(client, name), past, past)
  }
  const lose = (name: string) => fs.rmSync(path.join(addons, name), { recursive: true })
  for (const lost of [
    ['ForeverLens_BiS'],
    ['ForeverLens'],
    ['ForeverLens', 'ForeverLens_Journal'],
    ['ForeverLens/NOTICE'],
    ['ForeverLens/ForeverLens.toc', 'ForeverLens_BiS/Best.lua'],
    // Whole folders come first in the list, wherever they were found.
    ['ForeverLens_Journal', 'ForeverLens/Core.lua'],
  ]) {
    lost.forEach(lose)
    age()
    const before = contents(client)
    const gaps = { state: 'incomplete', version, gaps: lost }
    assert.deepEqual(kit.status(logs, bundle), gaps, lost.join())
    assert.throws(() => kit.install(logs, bundle), /Existing addon preserved/)
    assert.throws(() => kit.update(logs, bundle), /No addon to update/)
    const full = t.mock.method(fs, 'writeFileSync', (fd: number, data: Buffer) => {
      fs.writeSync(fd, data.subarray(0, 5))
      throw Error('simulated disk full')
    })
    assert.throws(() => kit.repair(logs, bundle), /安装未完成/)
    full.mock.restore()
    assert.deepEqual(contents(client), before)
    assert.deepEqual(kit.repair(logs, bundle), current)
    for (const name of Object.keys(before))
      assert.equal(fs.statSync(path.join(client, name)).mtimeMs, past.getTime(), name)
    // The player's own file went with the folder. Nothing else is missing.
    if (lost.includes('ForeverLens')) fs.writeFileSync(path.join(target, 'mine.txt'), 'mine')
    assert.deepEqual(contents(client), whole)
  }
  assert.throws(() => kit.repair(logs, bundle), /No addon to repair/)

  // A changed file means another build. Filling its gaps would mix the two.
  lose('ForeverLens_BiS')
  fs.appendFileSync(path.join(target, 'Meter.lua'), '-- mine')
  const mixed = contents(client)
  assert.deepEqual(kit.status(logs, bundle), { state: 'different', version, file: 'Meter.lua' })
  assert.throws(() => kit.repair(logs, bundle), /No addon to repair/)
  assert.deepEqual(contents(client), mixed)
})

test('同名但不含任何插件文件的文件夹是玩家自己的，不往里补', (t) => {
  const { client, logs, target } = mock(temp(t))
  const { version } = kit.install(logs, bundle)
  const sub = path.join(path.dirname(target), 'ForeverLens_BiS')
  const own = { state: 'different', version, file: 'ForeverLens_BiS/ForeverLens_BiS.toc' }
  for (const make of [
    () => {
      fs.mkdirSync(sub)
      fs.writeFileSync(path.join(sub, 'mine.txt'), 'mine')
    },
    () => fs.writeFileSync(sub, 'a file'),
  ]) {
    fs.rmSync(sub, { recursive: true })
    make()
    const before = contents(client)
    assert.deepEqual(kit.status(logs, bundle), own)
    assert.throws(() => kit.repair(logs, bundle), /No addon to repair/)
    assert.deepEqual(contents(client), before)
  }
  fs.rmSync(sub)
  fs.rmSync(target, { recursive: true })
  fs.writeFileSync(target, 'a file')
  assert.deepEqual(kit.status(logs, bundle), { state: 'different', version: '', file: 'ForeverLens.toc' })
})

test('路上哪个文件夹是链接就说哪个，三个插件文件夹也一样', (t) => {
  for (const [name, inside] of [
    ['_forever_', ''], ['Logs', 'Logs'], ['Interface', 'Interface'], ['AddOns', 'Interface/AddOns'],
  ]) {
    const { client, logs } = mock(temp(t))
    fs.mkdirSync(path.join(client, 'Interface/AddOns'), { recursive: true })
    const real = path.join(client, inside)
    const elsewhere = path.join(temp(t), 'elsewhere')
    fs.renameSync(real, elsewhere)
    fs.symlinkSync(elsewhere, real, 'junction')
    assert.deepEqual(kit.status(logs, bundle), { state: 'unavailable', version: '', link: name })
    assert.throws(() => kit.install(logs, bundle), /Pick the _forever_ folder/)
  }
  const { logs, target } = mock(temp(t))
  const { version } = kit.install(logs, bundle)
  for (const [name] of kit.folders) {
    const real = path.join(path.dirname(target), name)
    const elsewhere = path.join(temp(t), name)
    fs.renameSync(real, elsewhere)
    fs.symlinkSync(elsewhere, real, 'junction')
    // The files behind it are the very same, so no file is to blame.
    const found = { state: 'different', version: name === 'ForeverLens' ? '' : version, link: name }
    assert.deepEqual(kit.status(logs, bundle), found)
    // Without the link the way is free again.
    fs.unlinkSync(real)
    assert.equal(kit.status(logs, bundle).state, 'incomplete')
    assert.equal(kit.repair(logs, bundle).state, 'current')
  }
})

test('换下来的旧插件按文件夹列出并给出大小，别的文件夹和链接不算', (t) => {
  const { client, logs, target, int } = installedVersion(t)
  const none = { folders: [], size: 0 }
  assert.deepEqual(kit.replaced(logs), none)
  assert.deepEqual(kit.replaced(''), none)
  assert.deepEqual(kit.replaced(path.join(client, '..', 'none')), none)
  const size = (dir: string): number =>
    Object.keys(contents(dir)).reduce((sum, name) => sum + fs.statSync(path.join(dir, name)).size, 0)
  kit.update(logs, bundle)
  for (const [name] of kit.folders)
    fs.writeFileSync(path.join(path.dirname(target), name, name + '.toc'),
      fs.readFileSync(path.join(path.dirname(bundle), name, name + '.toc'), 'utf8').replace(/^## Version: .*/m, '## Version: 0.9.9'))
  assert.equal(kit.update(logs, bundle).backup, 'ForeverLens-0.9.9-2')
  // Not ours: the name of another addon, no addon inside, a link, and what the player packed up.
  for (const name of ['Other-1.0.0', 'ForeverLens-2.0.0', 'ForeverLens-old', 'ForeverLens_BiS-1.0'])
    fs.mkdirSync(path.join(int, name))
  fs.writeFileSync(path.join(int, 'ForeverLens-3.0.0'), 'a file')
  fs.symlinkSync(path.join(int, 'ForeverLens-0.9.9'), path.join(int, 'ForeverLens-4.0.0'), 'junction')
  fs.symlinkSync(int, path.join(int, 'ForeverLens-0.9.9', 'loop'), 'junction')
  const names = [
    'ForeverLens-0.9.9', 'ForeverLens-0.9.9-2', 'ForeverLens_BiS-0.9.9-2', 'ForeverLens_Journal-0.9.9-2',
  ]
  const found = kit.replaced(logs)
  assert.deepEqual(found.folders.map((p: string) => path.basename(p)).sort(), names)
  fs.unlinkSync(path.join(int, 'ForeverLens-0.9.9', 'loop'))
  assert.equal(found.size, names.reduce((sum, name) => sum + size(path.join(int, name)), 0))
  assert.ok(found.size > 30e6)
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
  assert.ok(!cfg.enabled && !cfg.tray && cfg.follow && cfg.pinned)
  assert.equal(cfg.pop, 'off')
  for (const pop of [true, 'always', '', null]) assert.equal(options(cfg, { pop }, 'win32').pop, 'off')
  assert.equal(options(cfg, { pop: 'wipe' }, 'win32').pop, 'wipe')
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
    { mainKey: cfg.briefKey, briefKey: '', pinned: false, pop: 'all' },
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

test('1.6.1 以前的两个弹出开关并成一个：开过第一个的都弹，只开第二个的仅未击杀时弹', (t) => {
  for (const [old, pop] of [
    [{ manaPop: true, autoPop: false }, 'all'],
    [{ manaPop: true, autoPop: true }, 'all'],
    [{ manaPop: false, autoPop: true }, 'wipe'],
    [{ autoPop: true }, 'wipe'],
    [{ manaPop: false, autoPop: false }, 'off'],
    [{}, 'off'],
    // Chosen since then, and an older version was used in between.
    [{ manaPop: true, autoPop: true, pop: 'off' }, 'off'],
  ] as const) {
    const root = temp(t)
    const file = path.join(root, 'desktop-v5.json')
    fs.writeFileSync(file, JSON.stringify({ enabled: false, directory: root, ...old }))
    const prefs = settings(root, true, 'win32')
    assert.equal(prefs.get().pop, pop, JSON.stringify(old))
    prefs.save(options(prefs.get(), { tray: true }, 'win32'))
    const saved = JSON.parse(fs.readFileSync(file, 'utf8'))
    assert.deepEqual([saved.pop, 'manaPop' in saved, 'autoPop' in saved], [pop, false, false])
    assert.equal(settings(root, true, 'win32').get().pop, pop)
  }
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

test('文字大小只有三档，按键、滚轮和菜单逐档调整，设置和主进程一致', (t) => {
  assert.deepEqual(offered, textSizes)
  for (const system of ['win32', 'darwin']) {
    let cfg = settings(temp(t), true, system).get()
    assert.equal(cfg.textSize, 1)
    assert.equal(options(cfg, { textSize: 1.2 }, system).textSize, 1)
    const shown: number[] = []
    const page = Object.assign(new EventEmitter(), {
      setZoomFactor: (n: number) => shown.push(n),
    })
    const win = { webContents: page }
    const save = (textSize: number) => {
      cfg = options(cfg, { textSize }, system)
      zoom.apply()
    }
    const zoom = zooming(win, () => cfg.textSize, save, system === 'darwin')
    const press = (key: string, more = {}) => {
      let prevented = false
      const held = system === 'darwin' ? { meta: true } : { control: true }
      page.emit('before-input-event', { preventDefault: () => (prevented = true) }, {
        type: 'keyDown', key, code: '', ...held, ...more,
      })
      return prevented
    }
    page.emit('did-navigate')
    assert.ok(press('=') && press('+') && press('+') && press('-') && press('0'))
    // On a French keyboard the digit needs Shift.
    assert.ok(press('+') && press('à', { code: 'Digit0' }))
    for (const more of [{ alt: true }, { type: 'keyUp' }, { meta: false, control: false }])
      assert.equal(press('+', more), false)
    assert.equal(press('k'), false)
    for (const direction of ['in', 'in', 'in', 'out']) page.emit('zoom-changed', {}, direction)
    assert.deepEqual(shown, [1, 1.1, 1.25, 1.1, 1, 1.1, 1, 1.1, 1.25, 1.1])
    const [actual, larger, smaller] = zoom.menu((cn: string) => cn)
    assert.deepEqual([actual.enabled, larger.enabled, smaller.enabled], [true, true, true])
    larger.click({}, {})
    assert.equal(cfg.textSize, 1.1)
    larger.click({}, win)
    assert.equal(cfg.textSize, 1.25)
    assert.equal(zoom.menu((cn: string) => cn)[1].enabled, false)
  }
})

test('关闭主窗口：Mac 留在程序坞，Windows 只在选择托盘时保留', () => {
  assert.equal(staysOpen({ platform: 'darwin', testing: false, tray: false, hasTray: false }), true)
  assert.equal(staysOpen({ platform: 'darwin', testing: true, tray: false, hasTray: false }), false)
  assert.equal(staysOpen({ platform: 'win32', testing: false, tray: true, hasTray: true }), true)
  assert.equal(staysOpen({ platform: 'win32', testing: false, tray: true, hasTray: false }), false)
  assert.equal(staysOpen({ platform: 'win32', testing: false, tray: false, hasTray: true }), false)
})
