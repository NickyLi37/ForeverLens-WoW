import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { createRequire } from 'node:module'
import { host } from './hostFake.ts'
import { diagnostics, type Look } from '../src/diagnostics.ts'
import { traditional } from '../src/traditional.ts'
import { idle, type DesktopState } from '../src/feed.ts'
import { guideData } from '../src/guideData.ts'
import { shortcutLabel } from '../src/platform.ts'
import links from '../src/links.json' with { type: 'json' }
const { siteURL, systemName } = createRequire(import.meta.url)('../desktop/report.cjs')

const look: Look = { locale: 'zh-CN', light: false, masked: false, width: 1366, height: 690, ratio: 1.25 }
const computer = { version: '1.7.0', system: 'Windows 11 (10.0.26100) x64', memory: 16, errors: '' }
const state = (options: object = {}, info: object = {}) =>
  ({
    generation: 1,
    info: { ...idle, state: 'ready', lines: 123456, advanced: true, ...info },
    options: {
      directory: 'D:\\Games\\_forever_\\Logs', enabled: true, follow: true, pop: 'wipe', pinned: false, tray: true,
      mainKey: 'Control+Shift+F10', briefKey: 'Control+Shift+F9', mainOK: false, briefOK: true, textSize: 1.1,
      newVersion: '', keptSettings: '', lastError: '', locale: 'zh-CN',
      addon: { state: 'older', version: '1.6.1', expectedVersion: '1.7.0' }, oldAddons: { folders: [], size: 0 },
      ...options,
    },
  }) as DesktopState

test('诊断信息写明版本、系统、插件、日志状态和设置，三种语言都读得懂', () => {
  const [brief, main] = ['Control+Shift+F9', 'Control+Shift+F10'].map((key) => shortcutLabel(key))
  const guides = guideData.number + ' · ' + guideData.date
  const errors = '2026-12-31 19:20:11 · ForeverLens 1.7.0 · win32 x64 · page\nRangeError: Invalid time value'
  const update = { current: '1.7.0', mode: 'manual', phase: 'error', error: 'network' } as const
  assert.equal(diagnostics(state(), { ...computer, errors }, update, look), `无限战纪 1.7.0 · Windows 11 (10.0.26100) x64 · 16 GB
界面：简体中文，深色，1366 × 690，缩放 125%，文字 110%，隐藏成员名 关
攻略数据：${guides}
插件：1.6.1，随附 1.7.0
日志：实时监控中，123,456 行，高级战斗日志 开
设置：启动时监控 开，自动切换 开，战后速览 仅未击杀时弹出，置顶 关，托盘 开
快捷键：速览 ${brief}，主窗口 ${main}（被占用）
更新：仅手动检查，出错 network

错误记录
${errors}
`)
  const english = diagnostics(
    state({ addon: { state: 'current', version: '1.7.0' }, briefKey: '' }, { state: 'off', lines: 0, advanced: null }),
    computer, null, { ...look, locale: 'en', light: true, masked: true, ratio: 1 },
  )
  assert.equal(english, `ForeverLens 1.7.0 · Windows 11 (10.0.26100) x64 · 16 GB
Interface: English, light, 1366 × 690, scale 100%, text 110%, hide names on
Guide data: ${guides}
Addon: 1.7.0
Log: Paused
Settings: watch at launch on, jump to fights on, quick review after wipes only, on top off, tray on
Shortcuts: quick review off, main window ${main} (in use)

No errors
`)
  const taiwan = diagnostics(state(), computer, null, { ...look, locale: 'zh-TW' })
  assert.match(taiwan, /^無限戰紀 1\.7\.0 · .*\n介面：繁體中文，深色，.*隱藏成員名 關\n/)
  assert.match(taiwan, /\n沒有錯誤紀錄\n$/)
})

test('插件的每种状态在诊断信息里都有一句', () => {
  const line = (addon: object, locale: Look['locale'] = 'zh-CN') =>
    diagnostics(state({ addon }), computer, null, { ...look, locale }).split('\n')[3].replace(/^\S+?[：:] ?/, '')
  const cases: [object, string, string][] = [
    [{ state: 'missing', version: '1.7.0' }, '没装', 'not installed'],
    [{ state: 'unavailable', version: '' }, '没找到游戏', 'game not found'],
    [{ state: 'unavailable', version: '', link: 'AddOns' }, '没找到游戏，AddOns 是链接', 'game not found, AddOns is a link'],
    [{ state: 'newer', version: '1.8.0', expectedVersion: '1.7.0' }, '1.8.0，随附 1.7.0', '1.8.0, bundled 1.7.0'],
    [{ state: 'older', version: '1.7.0', expectedVersion: '1.7.0', data: { number: 1, date: '2026-12-31' }, expectedData: { number: 2, date: '2027-01-08' } },
      '1.7.0，攻略数据 1，随附 2', '1.7.0, guide data 1, bundled 2'],
    [{ state: 'incomplete', version: '1.7.0', gaps: ['ForeverLens_BiS', 'ForeverLens/Core.lua'] },
      '1.7.0，缺 ForeverLens_BiS 等 2 项', '1.7.0, missing ForeverLens_BiS and others, 2 in all'],
    [{ state: 'incomplete', version: '1.7.0', gaps: ['ForeverLens_BiS'] },
      '1.7.0，缺 ForeverLens_BiS', '1.7.0, missing ForeverLens_BiS'],
    [{ state: 'different', version: '1.7.0', file: 'Core.lua' }, '1.7.0，Core.lua 被改过', '1.7.0, Core.lua was changed'],
    [{ state: 'different', version: '', file: 'Core.lua', unreadable: true }, 'Core.lua 读不了', 'Core.lua cannot be read'],
    [{ state: 'different', version: '1.7.0', link: 'ForeverLens' }, '1.7.0，ForeverLens 是链接', '1.7.0, ForeverLens is a link'],
    [{ state: 'different', version: '' }, '目录读不了', 'folder cannot be read'],
  ]
  for (const [addon, cn, us] of cases) assert.deepEqual([line(addon), line(addon, 'en')], [cn, us])
})

test('路径里的用户名、角色名和日志内容进不了诊断信息，也进不了反馈的网址', async (t) => {
  // Invented people, and whoever runs the test. The paths are put together here, so that none of
  // them stands in the repository.
  const me = os.userInfo().username
  const users = ['Grimwald', '李小明', 'Zoë Ö.', 'anna.k', me]
  const home = (user: string) => ['C:', 'Users', user].join('\\')
  const logs = fs.mkdtempSync(path.join(os.tmpdir(), 'Grimwald-李小明-'))
  // This directory is intentionally empty. Keep the Unicode path in the test without
  // invoking the native recursive tree walker on Windows.
  t.after(() => fs.rmdirSync(logs))
  const { api, app, failing } = host(t, { prefs: { directory: path.join(logs, '_forever_', 'Logs') } })
  t.mock.timers.enable({ apis: ['Date'], now: Date.UTC(2026, 11, 31, 12) })
  let seen = ''
  const note = (message: string, stack = '') => {
    api.noteError({ name: 'Error', message, stack })
    seen += api.diagnostics().errors + '\n'
  }
  const collect = () => {
    const s = api.desktop()
    // The name of a log can be changed by hand.
    s.info = { ...s.info, file: 'WoWCombatLog-Grimwald.txt', other: 'WoWCombatLog-李小明.txt' }
    for (const locale of ['en', 'zh-CN', 'zh-TW'] as const)
      seen += diagnostics(s, api.diagnostics(), null, { ...look, locale })
  }
  for (const user of users) {
    const win = home(user)
    const posix = ['', 'Users', user].join('/')
    const linux = ['', 'home', user].join('/')
    const url = 'file:///' + encodeURI(win.replaceAll('\\', '/'))
    for (const folder of [win, win.toLowerCase(), win.replaceAll('\\', '/'), '\\\\?\\' + win, '\\\\server\\' + user, posix, linux, url])
      for (const message of [
        `EPERM: operation not permitted, open '${folder}\\AppData\\x.json'`,
        `EBUSY: resource busy or locked, rename ${folder}/AppData/x.json -> ${folder}/y.json`,
        `Cannot find module "${folder}/desktop/x.cjs"`,
        `${folder} is not a directory`,
        `Bad folder(${folder})`,
        `cwd=${folder}`,
      ])
        note(message, `Error: ${message}\n    at read (${folder}\\resources\\app.asar\\desktop\\host.cjs:1:2)\n    at ${folder}/x.txt:3:4`)
    // Without the root it is still a folder.
    failing[0](Object.assign(Error(['Users', user, 'AppData'].join('\\') + ' is locked'), { code: 'EBUSY', path: win }))
    failing[1](Error('No access to ' + ['Users', user, 'AppData'].join('/')))
    failing[1](Error('No access to ' + ['home', user].join('/')))
    collect()
  }
  // Real errors of this computer.
  for (const read of [
    () => fs.readFileSync(path.join(os.homedir(), 'no such file 170')),
    () => fs.readdirSync(path.join(logs, 'none')),
    () => createRequire(path.join(os.homedir(), 'x.cjs'))('./none.cjs'),
    () => new URL(home('Grimwald')).pathname && JSON.parse('Grimwald,Player-9001-0ABCDEF1,"李小明"'),
  ]) {
    try {
      read()
      assert.fail('This has to fail')
    } catch (error) {
      failing[0](error)
      note((error as Error).message, (error as Error).stack)
    }
    collect()
  }
  assert.match(seen, /EBUSY|EPERM/)
  assert.match(seen, /host\.cjs:1:2/)
  for (const locale of ['en', 'zh-CN', 'zh-TW']) {
    const url = new URL(siteURL('issues:' + locale, app.getVersion()))
    // A local username can be a substring of the fixed repository owner. Verify the
    // complete destination, then inspect everything the app supplied to the form.
    assert.equal(url.origin + url.pathname, links.sites.issues)
    assert.equal(url.username + url.password + url.hash, '')
    seen += url.search + JSON.stringify([...url.searchParams])
  }
  const secrets = [...users.flatMap((user) => [user, encodeURI(user)]), os.homedir(), logs, 'Player-9001', 'WoWCombatLog']
  // On a computer whose user is called like a word of the program, the word may of course stand there.
  const own = /^(?:x64|arm64|error|page|program|node|test|user|admin|root|runner|desktop|reader)$/i
  for (const secret of secrets.filter((s) => !own.test(s)))
    assert.ok(!seen.toLowerCase().includes(secret.toLowerCase()), 'Found: ' + secret.length + ' characters of a secret')
})

test('复制前重新过滤旧错误，不带英文名、跨服名、任意文件名或栈里的自定义名称', (t) => {
  const { api, profile } = host(t)
  const head = '2026-12-27 18:05:35 · ForeverLens 1.6.1 · win32 x64 · page'
  const errors = [
    head + '\nError: Missing member Gladefern\n    at Gladefern (host.cjs:8:2)',
    head + '\nNorthwind: Cannot open log for Northwind-Frostmoon\n    at Northwind (Springfall.html:7:3)',
    head + '\nTypeError: Cannot read WoWCombatLog-Springfall.txt',
    head + '\nError: Player-9001-0ABCDEF1',
    head + ' Gladefern\nError: Northwind',
  ].join('\n\n')
  fs.writeFileSync(path.join(profile, 'errors.txt'), errors)
  const clean = api.diagnostics().errors
  assert.match(clean, /at host\.cjs:8:2/)
  assert.doesNotMatch(clean, /Gladefern|Northwind|Frostmoon|Springfall|WoWCombatLog|Player-9001/)
  for (const locale of ['en', 'zh-CN', 'zh-TW'] as const) {
    const copy = diagnostics(state(), { ...computer, errors }, null, { ...look, locale })
    assert.match(copy, /host\.cjs:8:2/)
    assert.doesNotMatch(copy, /Gladefern|Northwind|Frostmoon|Springfall|WoWCombatLog|Player-9001/)
  }
})

test('「反馈问题」打开玩家语言的空表单，只带版本和系统，Windows 也打得开', () => {
  assert.deepEqual(Object.keys(links.report).sort(), ['en', 'zh-CN', 'zh-TW'])
  // Electron opens no longer address on Windows.
  const longest = 'Windows 11 (10.0.26100.99999) arm64'
  for (const locale of ['en', 'zh-CN', 'zh-TW'] as const) {
    const url = siteURL('issues:' + locale, '10.10.10', longest)
    assert.ok(url.length < 2081, locale + ' ' + url.length)
    const { origin, pathname, searchParams } = new URL(url)
    assert.equal(origin + pathname, 'https://github.com/NickyLi37/ForeverLens-WoW/issues/new')
    assert.deepEqual([...searchParams.keys()], ['title', 'body'])
    const body = searchParams.get('body')!
    assert.ok(body.includes(links.report[locale].desktop + ' 10.10.10 · ' + longest))
    assert.doesNotMatch(body, /[{}]/)
    if (locale === 'en') assert.doesNotMatch(body, /\p{Script=Han}/u)
  }
  // It names the places in the settings the way they are called there.
  assert.match(links.report['zh-CN'].diagnostics, /「设置 → 关于」点「复制诊断信息」/)
  assert.match(links.report.en.diagnostics, /Settings → About with “Copy diagnostics”/)
  for (const [part, text] of Object.entries(links.report['zh-CN']))
    assert.equal(links.report['zh-TW'][part as 'body'], traditional(text), part)
})

test('网页只能报出固定的名字，网址由程序自己查', () => {
  for (const [key, url] of Object.entries(links.sites)) {
    assert.equal(siteURL(key), url)
    assert.match(url, /^https:\/\/[a-z.]+\//)
  }
  assert.equal(siteURL('item=19019'), 'https://www.wowhead.com/forever/item=19019')
  assert.equal(siteURL('spell=133'), 'https://www.wowhead.com/forever/spell=133')
  for (const key of [
    'https://example.com', 'toString', '__proto__', 'issues:', 'issues:toString', 'issues:de', 'item=0', 'item=1/../..',
    'spell=1234567890', 'npc=1', '', undefined, null, 7, {}, ['nga'],
  ])
    assert.equal(siteURL(key), undefined)
})

test('系统写成玩家认得的名字', () => {
  assert.equal(systemName({ platform: 'win32', arch: 'x64' }, '10.0.26100'), 'Windows 11 (10.0.26100) x64')
  assert.equal(systemName({ platform: 'win32', arch: 'x64' }, '10.0.19045'), 'Windows 10 (10.0.19045) x64')
  assert.equal(systemName({ platform: 'darwin', arch: 'arm64' }, '27.0'), 'macOS 27.0 arm64')
})
