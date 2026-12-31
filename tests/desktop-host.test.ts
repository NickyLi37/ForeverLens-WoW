import test, { type TestContext } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { host, settled } from './hostFake.ts'

function game(t: TestContext) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'lens-host-game-'))
  t.after(() => fs.rmSync(root, { recursive: true, force: true }))
  const client = path.join(root, '_forever_')
  const logs = path.join(client, 'Logs')
  fs.mkdirSync(logs, { recursive: true })
  fs.writeFileSync(path.join(client, 'Wow.exe'), 'TEST')
  return { client, logs, addons: path.join(client, 'Interface', 'AddOns') }
}
const watching = { state: 'ready', file: 'WoWCombatLog-010126_235945.txt', read: 1, total: 1, lines: 1, advanced: true, changed: 1 }

test('出错后本机留下时间、版本、错误和位置，不留姓名、日志内容和文件夹，也不发到别处', (t) => {
  const { api, win, profile, failing } = host(t)
  const file = path.join(profile, 'errors.txt')
  assert.equal(api.desktop().options.lastError, '')
  assert.equal(api.diagnostics().errors, '')
  const secrets = [
    '张三', 'Thrall', "Kel'Thuzad", 'Player-9001-0ABCDEF1', 'SPELL_DAMAGE', '3/1 20:14', 'someone', 'My Raids',
    'WoWCombatLog', 'Gladefern', 'Northwind', 'Frostmoon', 'Springfall',
  ]
  const stack = [
    '    at Raid (file:///opt/someone/ForeverLens/resources/app.asar/dist/ForeverLens.html:12:345)',
    '    at async read (/opt/someone/My Raids/desktop/host.cjs:7:9)',
    '    at D:\\someone\\My Raids\\WoWCombatLog.txt:1:1',
    '    at Gladefern (Springfall.cjs:9:4)',
    '    at Array.map (<anonymous>)',
    '    at 张三 (node:internal/fs/utils:351:7)',
    '    SPELL_DAMAGE,Player-9001-0ABCDEF1',
  ].join('\n')
  for (const message of [
    "Cannot read properties of undefined (reading '张三')",
    `Unexpected token 'S', "3/1 20:14:00.123  SPELL_DAMAGE,Player-9001-0ABCDEF1,"Thrall"... is not valid JSON`,
    "Cannot read properties of undefined (reading 'Kel'Thuzad')",
    'No unit Player-9001-0ABCDEF1 for 张三',
    "ENOENT: no such file or directory, open 'D:\\someone\\My Raids\\WoWCombatLog.txt'",
    'Cannot open /opt/someone/My Raids/Logs',
    'Cannot open D:\\someone\\My Raids for Thrall',
    'Missing member Gladefern',
    'Cannot read WoWCombatLog-Springfall.txt',
    'Cannot open log for Northwind-Frostmoon',
    'Bad line "3/1 20:14\nSPELL_DAMAGE,Thrall',
  ])
    api.noteError({ name: 'TypeError', message, stack: 'TypeError: ' + message + '\n' + stack })
  const text = fs.readFileSync(file, 'utf8')
  for (const secret of secrets) assert.ok(!text.includes(secret), secret + '\n' + text)
  // The last few of them go into the diagnostics.
  assert.equal(api.diagnostics().errors, text.trim().split('\n\n').slice(0, 5).join('\n\n'))
  const [newest] = text.split('\n\n')
  assert.match(newest, /^\d{4}-\d\d-\d\d \d\d:\d\d:\d\d · ForeverLens 1\.5\.1 · win32 \w+ · page\nTypeError: Bad line …\n/)
  assert.deepEqual(newest.split('\n').slice(2), [
    '    at ForeverLens.html:12:345',
    '    at host.cjs:7:9',
    '    at …:1:1',
    '    at …:9:4',
    '    at node:351:7',
  ])
  assert.match(text, /TypeError: Cannot read properties of undefined\n/)
  // The settings learn of it at once.
  const [, last] = win.webContents.sent.filter(([name]) => name === 'desktop-update').at(-1)!
  assert.equal(last.options.lastError, newest.slice(0, 16))

  // The program's own errors, a reader that ends and a page that goes are in the same file.
  failing[0](Object.assign(Error('boom'), { code: 'EPIPE' }))
  failing[1]('just a string')
  win.webContents.emit('render-process-gone', {}, { reason: 'crashed', exitCode: 5 })
  assert.match(api.diagnostics().errors, /^.* · page\nPageGone: crashed \(5\)\n\n.* · program\nError: …\n\n.* · program\nError: EPIPE\n/)
})

test('错误记录只留最近二十条，同一个错误反复出现不重复记，写不进去也不再出错', (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: Date.UTC(2026, 11, 27, 12) })
  const { api, profile } = host(t)
  const file = path.join(profile, 'errors.txt')
  const note = (line: number) => api.noteError({
    name: 'RangeError', message: 'Invalid time value', stack: '    at host.cjs:' + line + ':1',
  })
  const locations = () => [...fs.readFileSync(file, 'utf8').matchAll(/at host\.cjs:(\d+):1/g)].map((x) => +x[1])
  for (let i = 0; i < 500; i++) note(41)
  assert.deepEqual(locations(), [41])
  // Ten minutes later it is news again.
  t.mock.timers.setTime(Date.now() + 600001)
  note(41)
  assert.deepEqual(locations(), [41, 41])
  for (let i = 1; i <= 30; i++) note(i)
  assert.deepEqual(locations(), Array.from({ length: 20 }, (_, i) => 30 - i))
  const full = t.mock.method(fs, 'writeFileSync', () => {
    throw Object.assign(Error('full'), { code: 'ENOSPC' })
  })
  note(42)
  full.mock.restore()
  assert.equal(locations().includes(42), false)
  assert.deepEqual(fs.readdirSync(profile).filter((x) => x.endsWith('.tmp')), [])
  // Somebody has written into the file. What is not an entry goes, the entries stay.
  fs.writeFileSync(file, 'hello\n\n' + fs.readFileSync(file, 'utf8'))
  note(43)
  assert.deepEqual(locations().slice(0, 2), [43, 30])
  assert.ok(!fs.readFileSync(file, 'utf8').includes('hello'))
})

test('缺了子插件可以修复，换下来的旧插件报出大小，点了才移到回收站', async (t) => {
  const { logs, addons } = game(t)
  const { api, world } = host(t, { prefs: { directory: logs } })
  const options = () => api.desktop().options
  assert.deepEqual([options().addon.state, options().oldAddons], ['missing', { folders: [], size: 0 }])
  await api.addonAction('install')
  fs.rmSync(path.join(addons, 'ForeverLens_BiS'), { recursive: true })
  await api.addonAction('check')
  assert.deepEqual(options().addon.gaps, ['ForeverLens_BiS'])
  assert.equal((await api.addonAction('repair')).options.addon.state, 'current')
  await assert.rejects(api.addonAction('repair'), /没有可修复的插件/)

  for (const name of ['ForeverLens', 'ForeverLens_Journal', 'ForeverLens_BiS']) {
    const toc = path.join(addons, name, name + '.toc')
    fs.writeFileSync(toc, fs.readFileSync(toc, 'utf8').replace(/^## Version: .*/m, '## Version: 0.9.9'))
  }
  const { addon, oldAddons } = (await api.addonAction('update')).options
  assert.deepEqual([addon.state, addon.updated], ['current', true])
  const names = ['ForeverLens-0.9.9', 'ForeverLens_BiS-0.9.9', 'ForeverLens_Journal-0.9.9']
  assert.deepEqual([...oldAddons.folders].sort(), names)
  assert.ok(oldAddons.size > 1e6)
  // Looking around, checking and starting again leave them where they are.
  for (const action of ['target', 'source']) assert.equal((await api.addonAction(action)).options.addon.updated, true)
  assert.equal((await api.addonAction('check')).options.addon.updated, undefined)
  api.rescan()
  assert.deepEqual(world.binned, [])
  assert.deepEqual(options().oldAddons, oldAddons)
  const cleared = (await api.addonAction('clear')).options
  assert.deepEqual([cleared.addon.state, cleared.oldAddons], ['current', { folders: [], size: 0 }])
  assert.deepEqual(world.binned.map((x) => path.relative(path.dirname(addons), x)).sort(), names)
  assert.deepEqual(fs.readdirSync(addons).sort(), ['ForeverLens', 'ForeverLens_BiS', 'ForeverLens_Journal'])
})

test('回收站拒绝时说明原因，没移走的照样列着', async (t) => {
  const { logs, client } = game(t)
  const { api, shell } = host(t, { prefs: { directory: logs } })
  for (const name of ['ForeverLens-1.0.0', 'ForeverLens-1.1.0']) {
    fs.mkdirSync(path.join(client, 'Interface', name), { recursive: true })
    fs.writeFileSync(path.join(client, 'Interface', name, 'ForeverLens.toc'), '## Version: 1.0.0\n')
  }
  await api.addonAction('check')
  const { trashItem } = shell
  shell.trashItem = async (folder: string) => {
    if (folder.endsWith('1.1.0')) throw Error('Failed to perform delete operation')
    return trashItem(folder)
  }
  await assert.rejects(api.addonAction('clear'), /没能移走旧插件.*退出游戏后再试.* \/ .*Close the game/)
  assert.deepEqual(api.desktop().options.oldAddons.folders, ['ForeverLens-1.1.0'])
})

test('两份日志同时在写时，选中的那份交给读取线程，列表外的名字不收', async (t) => {
  const { logs } = game(t)
  const second = 'WoWCombatLog-010226_000056.txt'
  for (const file of [watching.file, second]) fs.writeFileSync(path.join(logs, file), 'x')
  const { api, win, readers } = host(t, { prefs: { directory: logs, enabled: true } })
  api.desktop()
  readers[0].emit('message', { info: { ...watching, other: second } })
  assert.equal(api.desktop().info.other, second)
  await api.watchLog(second)
  assert.deepEqual(readers[0].posted, [{ follow: second }])
  for (const wrong of ['../' + second, path.join(logs, second), 'WoWCombatLog.txt', 1, null])
    await assert.rejects(api.watchLog(wrong), /no longer on the list/)
  assert.equal(readers[0].posted.length, 1)

  // A reader that fails says why in the record, and the window that it has to be started again.
  readers[0].emit('message', { fault: { name: 'RangeError', message: 'Invalid time value', stack: '' } })
  assert.match(api.diagnostics().errors, / · reader\nRangeError: Invalid time value$/)
  assert.equal(win.webContents.sent.at(-1)![1].info.state, 'error')
  api.rescan()
  readers[1].emit('exit', 134)
  readers[1].emit('exit', 134)
  assert.match(api.diagnostics().errors, /^.* · reader\nReaderGone: exit code 134\n\n/)
  assert.equal(api.diagnostics().errors.match(/ReaderGone/g)?.length, 1)
  // Without a reader there is nobody to tell.
  await api.watchLog(second)
})

test('战后小窗也把自己的错误交给同一份记录', async (t) => {
  const { api, command } = host(t)
  api.quick()
  await settled()
  command({ type: 'error', error: { name: 'TypeError', message: 'x is not a function', stack: '' } })
  assert.match(api.diagnostics().errors, / · quick window\nTypeError: … is not a function$/)
})

test('读不出的设置在窗口里说到重新设置为止，两个文件都打得开', async (t) => {
  const { logs } = game(t)
  const app = host(t, { prefs: '{"directory":"' + logs })
  const { api, world, profile } = app
  const { keptSettings, directory, enabled } = api.desktop().options
  assert.match(keptSettings, /^desktop-v5-\d+\.json$/)
  assert.deepEqual([directory, enabled], ['', false])
  await api.openFile('settings')
  assert.deepEqual(world.shown, [path.join(profile, keptSettings)])
  assert.equal(api.desktopSettings({ locale: 'en' }).options.keptSettings, '')
  await api.openFile('settings')
  assert.equal(world.shown.length, 1)
  api.noteError({ name: 'Error', message: 'x', stack: '' })
  await api.openFile('errors')
  assert.deepEqual(world.opened, [path.join(profile, 'errors.txt')])
  world.refuses = 'No application'
  await assert.rejects(api.openFile('errors'), /打不开错误记录/)
})

test('装好的程序自己更新，微软商店的包交给商店更新，数据照样能更新', (t) => {
  const installed = host(t, { packaged: true })
  const bundled = path.join(installed.profile, 'resources', 'AddOns')
  assert.equal(fs.lstatSync(bundled).isSymbolicLink(), false)
  assert.notEqual(fs.realpathSync(bundled), fs.realpathSync('addon'))
  assert.ok(fs.existsSync(path.join(bundled, 'ForeverLens', 'Core.lua')))
  assert.equal(installed.api.updateStatus()?.current, '1.5.1')
  // A copy that nobody installed has no uninstaller, so there is nothing an installer could replace.
  assert.equal(host(t).api.updateStatus(), null)
  Object.assign(process, { windowsStore: true })
  t.after(() => void delete (process as { windowsStore?: boolean }).windowsStore)
  const store = host(t, { packaged: true })
  assert.equal(store.api.updateStatus(), null)
  assert.ok(store.api.contentStatus())
})
