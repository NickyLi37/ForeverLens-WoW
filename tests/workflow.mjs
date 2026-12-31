// Exercise the real Electron IPC and watch worker on synthetic, private temp paths.
import electronPath from 'electron'
import { _electron } from 'playwright-core'
import { raidLog } from './fixture.ts'
import { exampleBattle } from '../demo.mjs'
import pkg from '../package.json' with { type: 'json' }
import {
  mkdtemp, mkdir, readFile, writeFile, appendFile, rename, rm, stat, utimes,
} from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import assert from 'node:assert/strict'
const temp = await mkdtemp(path.join(tmpdir(), 'ForeverLens-follow-'))
const game = path.join(temp, '魔兽世界', '_forever_')
const folder = path.join(game, 'Logs')
const profile = path.join(temp, 'profile')
const file = path.join(folder, 'WoWCombatLog-010126_235945.txt')
const exe = process.argv[2]
// The program follows the system it runs on: where the game keeps its program,
// which shortcuts exist, and what closing the window does.
const mac = process.platform === 'darwin'
const hotkeys = mac ? ['Command+Alt+9', 'Command+Alt+0'] : ['Control+Shift+F9', 'Control+Shift+F10']
const executablePath = path.resolve(exe || electronPath)
const args = [...(exe ? [] : [process.cwd()]), '--test-hidden', '--user-data-dir=' + profile]
if (process.platform === 'win32') args.push('--force-device-scale-factor=1')
if (process.env.FL_KEY_TEST === '1') args.push('--test-keys')
let app, main, pocket
const errors = []
function observe(p) {
  p.on('pageerror', (e) => errors.push(e.message))
  p.on('request', (r) => {
    if (/^https?:/.test(r.url())) errors.push('Network request')
  })
  p.setDefaultTimeout(20000)
}
const el = (s, p = main) => p.locator(s).first()
async function click(s, p = main) {
  const locator = el(s, p)
  await locator.waitFor()
  await locator.dispatchEvent('click')
}
const wait = (s, p = main) => el(s, p).waitFor()
/** Waits for a state of the host. waitForFunction takes the promise of an async test for a yes. */
async function desktop(test) {
  for (let i = 0; i < 200; i++) {
    if (test(await main.evaluate(() => window.lens.desktop()))) return
    await main.waitForTimeout(100)
  }
  assert.fail('Not reached: ' + test)
}
/** The text size of the main window and of the quick window, in percent. */
const textSizes = () =>
  app.evaluate(({ BrowserWindow }) =>
    ['ForeverLens.html', 'Brief.html'].map((page) => {
      const win = BrowserWindow.getAllWindows().find((w) => w.webContents.getURL().endsWith(page))
      return Math.round(win.webContents.getZoomFactor() * 100)
    }),
  )
const ss = async (n, p = main) => {
  if (!process.env.FL_TEST_SHOTS) return
  await app.evaluate(
    ({ BrowserWindow }, url) =>
      BrowserWindow.getAllWindows()
        .find((w) => w.webContents.getURL() === url)
        .webContents.invalidate(),
    p.url(),
  )
  await new Promise((resolve) => setTimeout(resolve, 260))
  const content = await app.evaluate(async ({ BrowserWindow }, url) => {
    const win = BrowserWindow.getAllWindows().find((w) => w.webContents.getURL() === url)
    const capture = () =>
      win.webContents.capturePage(undefined, { stayHidden: true, stayAwake: true })
    await capture()
    await new Promise((resolve) => setTimeout(resolve, 270))
    await capture()
    const image = await capture()
    return image.toPNG().toString('base64')
  }, p.url())
  if (content)
    await writeFile(
      path.join(process.env.FL_TEST_SHOTS, n + '.png'),
      Buffer.from(content, 'base64'),
    )
}
try {
  // The game has been installed but never started, so there is no Logs folder yet.
  await mkdir(game, { recursive: true })
  await mkdir(profile)
  if (mac) await mkdir(path.join(game, 'World of Warcraft.app'))
  else await writeFile(path.join(game, 'Wow.exe'), 'TEST (non-executable)')
  await writeFile(
    path.join(profile, 'desktop-v5.json'),
    JSON.stringify({ enabled: true, directory: folder, autoPop: true }),
  )
  app = await _electron.launch({ executablePath, args, timeout: 40000 })
  if (exe) assert.equal(await app.evaluate(({ app }) => app.getVersion()), pkg.version)
  main = await app.firstWindow()
  observe(main)
  await el('.lang-btn').selectOption('zh-CN')
  await wait('.live-state:has-text("等待第一次启动游戏")')
  // With a folder set there is no demo, not even while there is nothing to read.
  await wait('.home-start:has-text("启动一次游戏后会出现日志文件夹")')
  if (process.platform === 'win32' && process.arch === 'x64') {
    // Use the real preload and settings controls. No network or installer on a test machine.
    await app.evaluate(({ session }) => {
      const updates = session.fromPartition('updates')
      updates.checks = []
      updates.fetch = async (url, init) => {
        updates.checks.push([url, init.credentials])
        return new Response(null, { status: 404 })
      }
      // The guide data are looked for in the same moment, in a session of their own.
      session.fromPartition('guide-data').fetch = async () => new Response(null, { status: 404 })
    })
    await click('.desktop-update')
    await wait('#update-options[data-phase=idle]')
    await wait('.ctrl-jumps [aria-controls=about-options][aria-current=true]')
    assert.equal(await el('#update-mode').inputValue(), 'manual')
    assert.equal(await main.evaluate(() => window.lens.updateAction('install').then((s) => s.phase)), 'idle')
    await ss('desktop-updates')
    await el('#update-mode').selectOption('notify')
    await wait('#update-options[data-phase=error]:has-text("暂时无法获取更新")')
    await el('#update-mode').selectOption('manual')
    await main.waitForFunction(async () => (await window.lens.updateStatus()).mode === 'manual')
    assert.deepEqual(await app.evaluate(({ session }) => session.fromPartition('updates').checks), [
      ['https://github.com/NickyLi37/ForeverLens-WoW/releases/latest/download/ForeverLens-windows-x64.json', 'omit'],
    ])
    await main.keyboard.press('Escape')
    await el('.desktop-body').waitFor({ state: 'detached' })
    console.log('PASS desktop update preferences, permission, missing release and manual fallback')
  }
  assert.equal(await main.locator('.home-meta, .home-recent-row').count(), 0)
  // Without a fight the journal still leads back to the page it was opened from.
  await click('nav [data-page=talents]')
  await click('nav [data-page=journal]')
  assert.equal(await el('.workspace-back').innerText(), '返回推荐天赋')
  await click('.workspace-back')
  await wait('.app[data-view=talents]')
  await click('.brand-home')
  await wait('.home-start')
  const options = await main.evaluate(async () => {
    const { options } = await window.lens.desktopSettings({ directory: 'ignored' })
    return options
  })
  assert.equal(options.directory, folder)
  await assert.rejects(
    main.evaluate(() => window.lens.desktopSettings({ mainKey: 'F10' })),
    /Invalid shortcut/,
  )
  await click('.home-start button:has-text("安装插件")')
  await wait('.desktop-body')
  await wait('[data-addon=missing]')
  await click('.addon-install')
  await wait('[data-addon=current]')
  const target = path.join(game, 'Interface', 'AddOns', 'ForeverLens')
  const toc = await readFile(path.join(target, 'ForeverLens.toc'), 'utf8')
  assert.match(toc, /^## Interface: 16001/m)
  assert.ok(toc.split(/\r?\n/).includes('## Version: ' + pkg.addonVersion))
  assert.match(toc, /ManaGear\.lua\r?\nDirectory\.lua/)
  assert.match(toc, /ItemCache\.lua\r?\n(?:\w+\.lua\r?\n)*Panel\.lua/)
  assert.doesNotMatch(toc, /^(Journal|Best|Loot|ItemTips)\.lua$/m)
  const modules = {
    ForeverLens_Journal: ['Guides', 'Loot', 'Odds', 'JournalTips', 'Drops', 'Tactics', 'Trash', 'Journal'],
    ForeverLens_BiS: ['BestData', 'BiSTips', 'TalentData', 'GearCN', 'GearTW', 'GearEN', 'Best'],
  }
  const moduleTocs = new Map()
  for (const [name, files] of Object.entries(modules)) {
    const dir = path.join(path.dirname(target), name)
    const manifest = path.join(dir, name + '.toc')
    const text = await readFile(manifest, 'utf8')
    moduleTocs.set(manifest, text)
    assert.ok(text.split(/\r?\n/).includes('## Version: ' + pkg.addonVersion))
    assert.match(text, /^## Dependencies: ForeverLens$/m)
    assert.match(text, /^## LoadOnDemand: 1$/m)
    assert.deepEqual(text.split(/\r?\n/).filter((line) => line.endsWith('.lua')), files.map((s) => s + '.lua'))
    for (const file of files) assert.ok((await readFile(path.join(dir, file + '.lua'))).length, file)
  }
  // A folder and a file that are gone come back, and the files beside them stay as they are.
  const missingModule = path.join(path.dirname(target), 'ForeverLens_BiS')
  const notice = path.join(target, 'NOTICE')
  assert.ok((await readFile(notice, 'utf8')).trim())
  await rename(missingModule, path.join(temp, 'held-module'))
  await rename(notice, path.join(temp, 'held-notice'))
  const { mtimeMs } = await stat(path.join(target, 'Core.lua'))
  await click('.addon-check')
  await wait('[data-addon=incomplete] p:has-text("ForeverLens_BiS")')
  await assert.rejects(
    main.evaluate(() => window.lens.addonAction('install')),
    /Existing addon preserved/,
  )
  await click('.addon-install:text-is("修复")')
  await wait('[data-addon=current]')
  for (const [manifest, text] of moduleTocs) assert.equal(await readFile(manifest, 'utf8'), text)
  assert.ok((await readFile(notice, 'utf8')).trim())
  assert.equal((await stat(path.join(target, 'Core.lua'))).mtimeMs, mtimeMs)
  await assert.rejects(
    main.evaluate(() => window.lens.addonAction('..')),
    /folder unavailable/,
  )
  assert.equal(await readFile(path.join(target, 'ForeverLens.toc'), 'utf8'), toc)
  await click('.addon-check')
  await wait('[data-addon=current]')
  console.log('PASS explicit user action creates just the Forever addon once in a test client')
  const tocFile = path.join(target, 'ForeverLens.toc')
  const versioned = async (version) => {
    await writeFile(tocFile, toc.replace('## Version: ' + pkg.addonVersion, '## Version: ' + version))
    for (const [manifest, text] of moduleTocs)
      await writeFile(manifest, text.replace('## Version: ' + pkg.addonVersion, '## Version: ' + version))
    await click('.addon-check')
  }
  await versioned('99.0.0')
  await wait('[data-addon=newer] p:has-text("可以直接使用")')
  assert.equal(await main.locator('.addon-controls .warn-status, .addon-install').count(), 0)
  await ss('addon-newer')
  await versioned('0.9.9')
  await writeFile(path.join(target, 'Core.lua'), '-- my changes\n')
  await click('.addon-check')
  await wait('.addon-install:has-text("更新插件")')
  await ss('addon-older')
  // The second half of a double click must not answer the question the first half asked.
  await el('.addon-install').dblclick()
  await wait('.addon-controls p:has-text("请先退出游戏")')
  assert.equal((await main.evaluate(() => window.lens.desktop())).options.addon.state, 'older')
  assert.match(await readFile(tocFile, 'utf8'), /^## Version: 0\.9\.9$/m)
  await ss('addon-confirm')
  await click('.addon-install')
  await wait('[data-addon=current] b:has-text("已更新")')
  const replaced = ['ForeverLens', ...Object.keys(modules)].map((name) => name + '-0.9.9')
  for (const name of replaced) await wait(`.old-addons:has-text("${name}")`)
  await ss('addon-updated')
  assert.equal(await readFile(tocFile, 'utf8'), toc)
  const moved = path.join(game, 'Interface', 'ForeverLens-0.9.9')
  assert.equal(await readFile(path.join(moved, 'Core.lua'), 'utf8'), '-- my changes\n')
  for (const [manifest, text] of moduleTocs) {
    const moduleName = path.basename(manifest, '.toc')
    const backup = path.join(game, 'Interface', moduleName + '-0.9.9', path.basename(manifest))
    assert.match(await readFile(backup, 'utf8'), /^## Version: 0\.9\.9$/m)
    assert.equal(await readFile(manifest, 'utf8'), text)
  }
  await click('.addon-check')
  await wait('[data-addon=current] b:has-text("已安装")')
  // The old folders stay until a click moves them to the bin, and nothing else goes there. This
  // stands in for the bin of the computer.
  await app.evaluate(({ shell }) => {
    const { rm } = process.getBuiltinModule('node:fs/promises')
    shell.binned = []
    shell.trashItem = async (folder) => {
      shell.binned.push(folder)
      await rm(folder, { recursive: true })
    }
  })
  await click('.old-addons button')
  await el('.old-addons').waitFor({ state: 'detached' })
  assert.deepEqual(
    (await app.evaluate(({ shell }) => shell.binned)).sort(),
    replaced.map((name) => path.join(game, 'Interface', name)).sort(),
  )
  await wait('[data-addon=current]')
  console.log('PASS newer addon left alone, older one updated after a confirmation, old folders binned by hand')
  await app.evaluate(({ shell }) => {
    shell.opened = []
    shell.openExternal = async (url) => void shell.opened.push(url)
  })
  assert.equal(await main.locator('.new-version').count(), 0)
  await writeFile(tocFile, toc.replace(/^(## X-ForeverLens-Desktop: ).*/m, '$1999.0.0'))
  await click('.addon-check')
  await click('.new-version:has-text("有新版本 999.0.0")')
  const inApp = !!(await main.evaluate(() => window.lens.updateStatus()))
  if (inApp) await wait('#update-options .accent:has-text("999.0.0")')
  // Every address of the settings opens in the browser: the sources of the addon and of the
  // program, and the two ways to report a problem.
  for (const name of ['新手盒子', 'CurseForge', 'NGA 主帖', 'GitHub 发布页', '反馈问题', 'NGA 回帖'])
    await click('.desktop-body .more:text-is("' + name + '")')
  const opened = await app.evaluate(({ shell }) => shell.opened)
  const form = opened.findIndex((url) => url.includes('/issues/new?'))
  const [report] = opened.splice(form, 1)
  const { sites } = JSON.parse(await readFile('src/links.json', 'utf8'))
  assert.deepEqual(opened, [
    ...(inApp ? [] : [sites.releases]),
    sites.wclbox, sites.curseforge, sites.nga, sites.releases, sites.nga,
  ])
  const version = await app.evaluate(({ app }) => app.getVersion())
  assert.ok(report.startsWith(sites.issues + '?'))
  assert.ok(new URL(report).searchParams.get('body').includes('桌面端 ' + version + ' · '), report)
  await writeFile(tocFile, toc)
  await click('.addon-check')
  await wait('[data-addon=current]')
  assert.equal(await main.locator('.new-version').count(), 0)
  console.log('PASS newer desktop version named by the installed addon')
  await main.locator('.addon-controls').evaluate((el) => el.scrollIntoView({ block: 'nearest' }))
  await ss('settings')
  // Following starts by itself once the game has made the folder.
  await mkdir(folder)
  await wait('.live-state:has-text("等待新日志")')
  await wait('.home-start:has-text("文件夹里还没有日志")')
  assert.ok(await el('nav [data-page=night]').isDisabled())
  // The file still has the two switches of 1.6.1, and only the one for wipes was on.
  assert.deepEqual(await main.locator('[data-pop][aria-pressed=true]').allInnerTexts(), ['仅未击杀时弹出'])
  if (mac) {
    // macOS keeps the program in the Dock, so the tray choice gives way to a note,
    // and the menu bar and the Dock carry the commands.
    assert.equal(await main.locator('[data-option=tray]').count(), 0)
    assert.match(await el('.dock-note').innerText(), /程序坞.*⌘Q/)
    const menus = await app.evaluate(({ Menu }) =>
      Menu.getApplicationMenu().items.map((menu) => ({
        label: menu.label,
        roles: menu.submenu.items.map((item) => item.role || item.type),
        keys: menu.submenu.items.map((item) => item.accelerator).filter(Boolean),
      })),
    )
    assert.equal(menus.length, 4)
    assert.deepEqual(menus[2].keys, ['Command+0', 'Command+Plus', 'Command+-'])
    assert.deepEqual(menus[0].roles.filter((role) => role !== 'separator' && role !== 'normal'), [
      'about', 'hide', 'hideothers', 'unhide', 'quit',
    ])
    assert.ok(menus[0].keys.includes('Command+,'))
    assert.deepEqual(
      menus.slice(1).map((menu) => [menu.label, menu.roles.filter((role) => role !== 'separator')]),
      [
        ['编辑', ['undo', 'redo', 'cut', 'copy', 'paste', 'selectall']],
        ['显示', ['normal', 'normal', 'normal']],
        ['窗口', ['minimize', 'zoom', 'close', 'front']],
      ],
    )
    assert.deepEqual(await main.locator('[data-key=briefKey] option').evaluateAll((list) =>
      [list.length, list[1].value, list[1].textContent, list.find((o) => o.selected).textContent]),
      [64, 'Command+Alt+1', '⌥⌘1', '⌥⌘9'],
    )
    console.log('PASS macOS menu bar, Dock note and ⌘ shortcuts')
  } else assert.equal(await el('[data-option=tray]').isChecked(), false)
  if (process.env.FL_KEY_TEST === '1') {
    const keys = await app.evaluate(
      ({ globalShortcut }, list) => list.map((k) => globalShortcut.isRegistered(k)),
      hotkeys,
    )
    assert.deepEqual(keys, [true, true])
    console.log('PASS native registration of both global shortcuts')
  }
  await click('.dialogHead button')
  const list = raidLog().split('\r\n')
  const stop = list.findIndex((l) => l.includes('ENCOUNTER_END'))
  const toWrite = list.slice(0, stop).join('\r\n') + '\r\n'
  const end = list[stop] + '\r\n'
  const rest = list.slice(stop + 1).join('\r\n') + '\r\n'
  const bytes = Buffer.from(toWrite)
  const split = bytes.indexOf('模拟首领') + 1
  // These logs are from January, so the program takes them for copies while it runs, and what they
  // hold is no news. Once it has looked through the folder anew, whatever follows is.
  const anew = async (name) => {
    const { generation: before } = await main.evaluate(() => window.lens.desktop())
    await main.evaluate(() => window.lens.rescan())
    await desktop(({ generation, info }) => generation > before && info.file === name && info.read === info.total)
  }
  /** Goes over to another log, then writes what follows its first line. */
  const begins = async (name, text) => {
    const start = text.indexOf('\n') + 1
    await writeFile(path.join(folder, name), text.slice(0, start))
    await anew(name)
    await appendFile(path.join(folder, name), text.slice(start))
  }
  await writeFile(file, bytes.subarray(0, split))
  await wait('.live-state:has-text("实时监控中")')
  await anew(path.basename(file))
  await appendFile(file, bytes.subarray(split))
  await wait('.live-state:has-text("战斗记录中")')
  assert.equal(app.windows().length, 1)
  const nextPanel = app.waitForEvent('window')
  await appendFile(file, end)
  await wait('.raid-result.wipe')
  await wait('.rv-overview')
  pocket = await nextPanel
  observe(pocket)
  await wait('.cause .verdict', pocket)
  // No rule and no guide card cover this boss, so there is no advice to give.
  assert.equal(await pocket.locator('.verdict-head p').count(), 0)
  assert.equal(await el('.verdict .line .name', pocket).innerText(), '队员20-测试甲')
  // One death alone is gold, as in the main window. Red stands for several within seconds.
  assert.deepEqual(
    await el('.verdict', pocket).evaluate((box) => {
      const gold = box.appendChild(document.createElement('i'))
      gold.style.color = 'var(--gold)'
      const inks = [gold, box.querySelector('svg'), box.querySelector('.line > time')].map((e) => getComputedStyle(e).color)
      gold.remove()
      return inks.map((ink) => ink === inks[0])
    }),
    [true, true, true],
  )
  assert.match(await el('h1', pocket).innerText(), /模拟首领/)
  assert.equal(await el('.raid-reach').innerText(), '最低 14.6%')
  assert.equal(await el('.progress b', pocket).innerText(), '14.6%')
  assert.equal((await el('.pullPicker').innerText()).split('\n')[0], '第 1 / 1 次尝试')
  assert.equal(await pocket.evaluate(() => typeof window.lens), 'undefined')
  assert.equal(await main.evaluate(() => typeof window.pocket), 'undefined')
  // Only the main page has copy buttons, so only the main page may write.
  assert.equal(
    await pocket.evaluate(() =>
      navigator.clipboard.writeText('synthetic').then(() => 'granted', (e) => e.name),
    ),
    'NotAllowedError',
  )
  await ss('wipe-mini', pocket)
  await ss('wipe-desktop')
  // From a death to the casts of the healers around it.
  await click('.verdict .gaps', pocket)
  await wait('.record-tabs .casts[aria-selected=true]')
  await wait('.hc-hit:has-text("裂地 3,200")')
  console.log('PASS end marker → new wipe, review, isolated quick window and healing gaps from it')
  await click('nav [data-tab=team]', pocket)
  await wait('.players', pocket)
  assert.equal(await pocket.locator('.players>button').count(), 20)
  await el('.quick-search', pocket).fill('队员17')
  assert.equal(await pocket.locator('.players>button').count(), 1)
  assert.equal(await el('.players .name', pocket).innerText(), '队员17-测试甲')
  await el('.quick-search', pocket).fill('测试乙')
  assert.equal(await pocket.locator('.players>button').count(), 1)
  assert.equal(await el('.players .name', pocket).innerText(), '同名-测试乙')
  await el('.quick-search', pocket).fill('')
  // Places for what somebody did, none for what they took.
  const places = async () => (await pocket.locator('.players>button .rank').allInnerTexts()).filter(Boolean)
  assert.equal((await places())[0], '1')
  await click('.totals button:nth-child(3)', pocket)
  assert.deepEqual(await places(), [])
  await click('.totals button:nth-child(1)', pocket)
  // Only an allowlisted summary section on the active pull reaches the main
  // window. Check the rejected requests together with the next valid delivery.
  await main.evaluate(() => {
    window.briefLinks = []
    window.stopBriefLinks = window.lens.onLink((link) => window.briefLinks.push(link))
    window.briefSelections = []
    window.stopBriefSelections = window.lens.onSelect((value) => window.briefSelections.push(value))
  })
  await assert.rejects(
    main.evaluate(() => window.lens.brief({ data: { id: 'incomplete' }, notify: false })),
    /Invalid brief/,
  )
  const id = await pocket.evaluate(async () => {
    const { brief } = await window.pocket.command({ type: 'ready' })
    await window.pocket.command({ type: 'select', id: brief.id + '-stale' })
    const valid = { id: brief.id, page: 'summary', section: 'supplies' }
    for (const invalid of [
      { id: brief.id + '-stale' },
      { member: -1 },
      { member: brief.team.length },
      { section: 'unknown' },
      { section: ['supplies'] },
      { page: 'battle', section: undefined, time: brief.duration + 1 },
      { time: 0 },
      { page: 'battle' },
      { page: 'supplies' },
    ]) {
      await window.pocket.command({ type: 'open', link: { ...valid, ...invalid } })
    }
    return brief.id
  })
  await click('[data-section=supplies]', pocket)
  await wait('.record-tabs .supplies[aria-selected=true]')
  await wait('.su-person')
  const links = await main.evaluate(() => {
    window.stopBriefLinks()
    window.stopBriefSelections()
    return window.briefLinks.map(({ id, page, section }) => ({ id, page, section }))
  })
  assert.deepEqual(links, [{ id, page: 'summary', section: 'supplies' }])
  assert.deepEqual(await main.evaluate(() => window.briefSelections), [])
  console.log('PASS quick review opens supplies on the active fight and rejects invalid links')
  await click('[data-section=aura]', pocket)
  await wait('.fl-effect-list button')
  await click('.totals button:nth-child(2)', pocket)
  await ss('brief-stats', pocket)
  const leader = await el('.players .name', pocket).innerText()
  await click('.players>button', pocket)
  await wait('.pr-report')
  await wait('.pr-measures [aria-pressed=true]:has-text("有效治疗")')
  assert.equal(await el('.pr-selector b').innerText(), leader)
  for (const name of ['interrupt', 'dispel', 'death']) {
    await click('[data-section=' + name + ']', pocket)
    await wait('.record-tabs .' + name + '[aria-selected=true]')
    await wait('.pr-logrow')
  }
  console.log('PASS quick window → healer details, interrupts, dispels and deaths')
  await click('header button[aria-pressed=true]', pocket)
  await wait('header button[aria-pressed=false]', pocket)
  assert.equal(
    await app.evaluate(({ BrowserWindow }) =>
      BrowserWindow.getAllWindows()
        .find((w) => w.webContents.getURL().endsWith('Brief.html'))
        .isAlwaysOnTop(),
    ),
    false,
  )
  await click('nav [data-tab=cause]', pocket)
  await click('.verdict .watch', pocket)
  // The replay runs from six seconds before the death, as it does from every other page.
  await wait('.transport [title="暂停 (空格)"]')
  const from = (time) =>
    main.waitForFunction((t) => document.querySelector('.transport time').title > t, time)
  await from('00:11.350')
  // While it runs, another click makes it go on from there.
  await pocket.evaluate(
    (id) => window.pocket.command({ type: 'open', link: { id, page: 'battle', time: 2 } }),
    id,
  )
  await main.waitForFunction(() => {
    const { title } = document.querySelector('.transport time')
    return title > '00:02.200' && title < '00:11'
  })
  await click('.verdict .watch', pocket)
  await from('00:11.350')
  await click('.transport .play')
  await wait('.transport [title="播放 (空格)"]')
  const paused = await el('.transport time').getAttribute('title')
  assert.ok(paused < '00:17.350', paused)
  const camera = await el('[aria-label="回放镜头"]').inputValue()
  assert.ok(camera.startsWith('Player-'))
  await appendFile(file, rest)
  await wait('.latest-pull')
  await wait('.raid-result.wipe')
  assert.equal(await el('.transport time').getAttribute('title'), paused)
  await click('.latest-pull')
  await wait('.raid-result.kill')
  // The new pull opens on the tab that was last in use.
  await wait('.record-tabs .death[aria-selected=true]')
  await click('.record-tabs .damage')
  await wait('.raid-member')
  await wait('.pullPicker:has-text("第 2 / 2 次尝试")')
  console.log('PASS stats, pin, replay from before a death, preserving replay on a new kill')
  await click('.desktop-config')
  await click('[data-option=enabled]')
  await wait('.live-state:has-text("监控已暂停")')
  await el('[data-key=briefKey]').selectOption('')
  await main.waitForFunction(() => document.querySelector('[data-key=briefKey]')?.value === '')
  if (process.env.FL_KEY_TEST === '1')
    assert.equal(
      await app.evaluate(({ globalShortcut }, key) => globalShortcut.isRegistered(key), hotkeys[0]),
      false,
    )
  await click('.text-size button:has-text("125%")')
  await wait('.text-size button[aria-pressed=true]:has-text("125%")')
  assert.deepEqual(await textSizes(), [125, 100])
  await click('.dialogHead button')
  await el('.lang-btn').selectOption('zh-TW')
  await desktop(({ options }) => options.locale === 'zh-TW')
  await pocket.waitForFunction(() => document.documentElement.lang === 'zh-TW' && document.title.includes('戰後速覽'))
  // A path keeps its spelling in every language.
  await click('.desktop-config')
  assert.equal(await el('.log-path strong').innerText(), folder)
  await click('.dialogHead button')
  assert.equal(await el('.quick-pull span', pocket).innerText(), '第 2 / 2 次嘗試')
  await el('.lang-btn').selectOption('en')
  await click('.theme-btn')
  await wait('.live-state:has-text("Paused")')
  await click('.open-brief')
  await wait('html[lang=en][data-theme=light] .cause', pocket)
  await wait('.quick-pull span:text-is("Pull 2 / 2")', pocket)
  // Whoever pages from pull to pull compares one thing, and keeps the tab and the ranking.
  await click('nav [data-tab=team]', pocket)
  await click('.totals button:nth-child(2)', pocket)
  await ss('light-stats', pocket)
  await click('.quick-pull button:first-child', pocket)
  await wait('.quick-pull span:text-is("Pull 1 / 2")', pocket)
  await wait('.team .totals button:nth-child(2)[aria-pressed=true]', pocket)
  assert.equal(await el('.raid-result.kill').count(), 1)
  await click('.quick-pull button:last-child', pocket)
  await wait('.quick-pull span:text-is("Pull 2 / 2")', pocket)
  await app.evaluate(({ BrowserWindow }) =>
    BrowserWindow.getAllWindows()
      .find((w) => w.webContents.getURL().endsWith('Brief.html'))
      .setContentSize(380, 410),
  )
  await pocket.waitForFunction(() => innerWidth <= 390 && innerHeight <= 420)
  for (const tab of ['cause', 'team', 'mana']) {
    await click('nav [data-tab=' + tab + ']', pocket)
    await ss('compact-' + tab, pocket)
    const overflow = await pocket.evaluate(() =>
      [
        ...document.querySelectorAll(
          'header, nav, nav button, main, .line, .totals, .jumps, .roster-filter, .players, .players > *, table, footer',
        ),
      ]
        .filter((e) => e.scrollWidth > e.clientWidth + 1)
        .map((e) => e.className || e.tagName),
    )
    assert.deepEqual(overflow, [])
  }
  console.log(
    'PASS independent pull selection, player search, aura jump and compact English layout',
  )
  await main.reload()
  await wait('.live-state:has-text("Paused")')
  assert.deepEqual(await textSizes(), [125, 100])
  assert.equal(
    JSON.parse(await readFile(path.join(profile, 'desktop-v5.json'), 'utf8')).textSize,
    1.25,
  )
  await app.evaluate(({ BrowserWindow }, modifiers) => {
    const win = BrowserWindow.getAllWindows().find((w) =>
      w.webContents.getURL().endsWith('ForeverLens.html'),
    )
    win.webContents.sendInputEvent({ type: 'keyDown', keyCode: '0', modifiers })
  }, [mac ? 'meta' : 'control'])
  await click('.desktop-config')
  await wait('.text-size button[aria-pressed=true]:has-text("100%")')
  assert.deepEqual(await textSizes(), [100, 100])
  console.log('PASS text size of the main window from the settings and the keyboard')
  // As if the last pull had ended just now: the first one is there before it has settled.
  await utimes(file, new Date(), new Date())
  await click('[data-option=enabled]')
  await wait('.home-raids .home-meta:has-text("1 boss pull")')
  await wait('.live-state:has-text("Live")')
  await click('.dialogHead button')
  await wait('.home-raids .home-meta:has-text("2 boss pulls")')
  await wait('.home-resume:has-text("模拟首领")')
  // Read anew because its date has changed, the log keeps its last pull until that has settled.
  await click('.home-resume')
  await wait('.raid-result.kill')
  const settling = main.evaluate(
    () =>
      new Promise((done) => {
        const stop = window.lens.updates((m) => m.info.state === 'settling' && done(stop()))
      }),
  )
  await utimes(file, new Date(), new Date())
  await settling
  await main.waitForTimeout(400)
  assert.equal(await main.locator('.raid-result.kill').count(), 1)
  await wait('.pullPicker:has-text("Pull 2 / 2")')
  await wait('.live-state:has-text("Live")')
  await click('.brand-home')
  // Trash that is over meanwhile leaves the reader's place in the replay alone.
  await click('.home-replay')
  await main.keyboard.press('Home')
  for (let i = 0; i < 4; i++) await main.keyboard.press('Shift+ArrowRight')
  await wait('.transport time[title="00:20.000"]')
  await click('.brand-home')
  const blow = list.find((l) => l.includes('  SPELL_DAMAGE,')).replace(/^.*?  /, '')
  const trash = ['00', '02', '04', '06', '40']
    .map((s) => `01/02/2026 01:00:${s}.0008  ${blow.replaceAll('91000-', '93000-')}\r\n`)
    .join('')
  await appendFile(file, trash)
  await wait('.home-current')
  const { size } = await stat(file)
  await desktop(({ info }) => info.read === size)
  await main.waitForTimeout(400)
  await click('.home-resume')
  await wait('.transport time[title="00:20.000"]')
  await click('.brand-home')
  await click('.home-supplies')
  await wait('.su-person')
  await click('.brand-home')
  await click('.home-resume')
  await wait('.raid-result.kill')
  await wait('.pullPicker:has-text("Pull 2 / 2")')
  await click('.desktop-config')
  await click('.rescan')
  await click('.dialogHead button')
  await wait('.live-state:has-text("Live")')
  await wait('.pullPicker:has-text("Pull 2 / 2")')
  assert.equal(await readFile(file, 'utf8'), toWrite + end + rest + trash)
  console.log('PASS pause, persisted preferences, rescan without duplicates and no HTTP')
  // The game was started again on the same evening, and its new log has no boss fight. After a
  // restart of the program the pulls of the evening are there all the same, without a click.
  const newer = 'WoWCombatLog-010226_000056.txt'
  const quiet = list.filter((row) => !/ENCOUNTER_(START|END)/.test(row)).join('\r\n') + '\r\n'
  await begins(newer, quiet)
  await main.reload()
  await wait(`[data-log="${newer}"][data-followed=true][data-state=read]`)
  await wait(`[data-log="${path.basename(file)}"][data-followed=false][data-state=read]`)
  await wait('.home-current:has-text("模拟首领")')
  assert.match(await el('.home-raids .home-meta').innerText(), /2 boss pulls/)
  assert.equal(await main.locator('.home-logs .home-meta, .home-previous-log, .message').count(), 0)
  await wait('.live-source:has-text("010226_000056")')
  assert.deepEqual(errors, [])
  console.log('PASS an evening in two logs is complete after a restart, and the newer one stays live')

  // On another evening again no boss fight. Now nothing else is read until it is asked for.
  const alone = 'WoWCombatLog-0103' + '26_185944.txt'
  await begins(alone, quiet.replaceAll('-00000000AA', '-00000000AD')
    .replace(/^01\/01\/2026 23/gm, '01/03/2026 18').replace(/^01\/02\/2026 00/gm, '01/03/2026 19'))
  await main.reload()
  await wait(`[data-log="${alone}"][data-followed=true][data-state=read]`)
  await wait('.home-logs .home-meta:has-text("No boss fight in the newest log")')
  await main.waitForTimeout(400)
  for (const earlier of [newer, path.basename(file)])
    assert.equal(await el(`[data-log="${earlier}"]`).getAttribute('data-state'), 'new')
  for (const wrong of ['../' + newer, path.join(folder, newer), 'WoWCombatLog.txt', 1, null])
    await assert.rejects(
      main.evaluate((name) => window.lens.readLog(name), wrong),
      /no longer on the list/,
    )
  // A wrong folder changes nothing and is named in one language. The log is read to its end
  // even if the same folder is chosen again meanwhile.
  const pick = (dir) => app.evaluate(({ app, dialog }, dir) => {
    dialog.showOpenDialog = async (_, { title }) => {
      app.asked = title
      return { canceled: false, filePaths: [dir] }
    }
  }, dir)
  await click('.desktop-config')
  await pick(temp)
  await click('.choose-folder')
  await wait('.desktop-body [role=alert]')
  assert.match(await el('.desktop-body [role=alert]').innerText(), /^Forever is not here\.[ -~]+$/)
  assert.equal(await app.evaluate(({ app }) => app.asked), 'Pick the _forever_ folder of the game')
  await pick(folder)
  // The log that is offered has no boss fight either. The one before it is of the same evening.
  await click('.home-previous-log')
  await click('.choose-folder')
  await wait('.desktop-body:not(:has([role=alert]))')
  await click('.dialogHead button')
  await wait(`[data-log="${path.basename(file)}"][data-state=read][aria-current=true]`)
  await wait('.home-current:has-text("模拟首领")')
  assert.equal(await main.locator('.home-previous-log').count(), 0)
  const loaded = async () => [
    await main.locator('.home-raids .home-meta').innerText(),
    await main.locator('.home-current').innerText(),
    await main.locator('.home-log').allInnerTexts(),
  ]
  const before = await loaded()
  assert.match(before[0], /2 boss pulls/)
  await click(`[data-log="${path.basename(file)}"]`)
  assert.deepEqual(await loaded(), before)
  assert.equal(await main.locator('.latest-pull').count(), 0)
  assert.equal(await readFile(file, 'utf8'), toWrite + end + rest + trash)
  // Each log that cannot be read keeps its own line. They are of two evenings, or the click on one
  // would have the other read as well.
  const broken = []
  for (const version of [23, 21]) {
    const name = `WoWCombatLog-12${version}25_200000.txt`
    const row = list[0].replace('01/01/2026', `12/${version}/2025`).replace(',22,', `,${version},`)
    await writeFile(path.join(folder, name), row + '\r\n')
    await utimes(path.join(folder, name), 1766500000 + version, 1766500000 + version)
    broken.push(name)
  }
  await main.evaluate(() => window.dispatchEvent(new Event('focus')))
  for (const [i, name] of broken.entries()) {
    assert.equal(await el(`[data-log="${name}"]`).getAttribute('data-state'), 'new')
    await click(`[data-log="${name}"]`)
    await wait(`.import-report li:nth-child(${i + 1}):has-text("${name}")`)
  }
  assert.deepEqual(errors, [])
  console.log('PASS recent logs: quiet newest log, earlier log on request, only listed files')
  // Two more pulls, logged without positions.
  const plain = raidLog(20, false)
    .replace(/^01\/0(\d)/gm, (_, day) => '01/0' + (+day + 2))
    .replaceAll('-00000000AA', '-00000000AB')
  await click('.home-resume')
  await begins('WoWCombatLog-010326_235945.txt', plain)
  await wait('.live-state.caution')
  // Another evening: four pulls to choose from, and each evening counts from one.
  await main.locator('.pullPicker optgroup option').nth(3).waitFor({ state: 'attached' })
  assert.equal(await main.locator('.pullPicker optgroup').count(), 2)
  assert.equal((await el('.pullPicker').innerText()).split('\n')[0], 'Pull 2 / 2')
  await click('nav [data-page=battle]')
  await wait('.waiting:has-text("Turn on Advanced Combat Logging")')
  // Trails, names, adds and spread have nothing to show.
  assert.equal(await main.locator('.stagehead .tools button:disabled').count(), 4)
  await ss('no-positions')
  assert.deepEqual(errors, [])
  console.log('PASS warning and reason for a log without positions')
  // A saved ruling belongs to its pull, not to one reading of the log.
  await el('.lang-btn').selectOption('zh-CN')
  const watched = path.join(folder, 'WoWCombatLog-010526_000056.txt')
  await begins(path.basename(watched), exampleBattle() + '\r\n')
  await click('.latest-pull')
  await wait('.when time[title$="19:47:34"]')
  await click('nav button:has-text("机制复盘")')
  await click('.co-nav button:nth-child(2)')
  await click('.co-event-main')
  await click('.co-ruling button:has-text("确认失误")')
  await click('button[title="另存个人复盘"]')
  await click('button:has-text("保存到本机")')
  await wait('.message:has-text("已保存到本机")')
  await main.reload()
  await click('.home-resume')
  await click('nav button:has-text("机制复盘")')
  await wait('.co-nav > span:has-text("已确认 1 次")')
  // The second time only the date of the file changes, as when the game closes it.
  for (const again of [
    async () => {
      await click('.desktop-config')
      await click('.rescan')
      await click('.dialogHead button')
    },
    () => utimes(watched, new Date(), new Date()),
  ]) {
    await main.evaluate(() => {
      window.readAgain = new Promise((done) => {
        window.lens.updates((m) => m.compressed && m.info.state === 'ready' && done())
      })
    })
    await again()
    await main.evaluate(() => window.readAgain)
    await new Promise((resolve) => setTimeout(resolve, 600))
    assert.match(await el('.co-nav > span').innerText(), /已确认 1 次/)
  }
  assert.deepEqual(errors, [])
  console.log('PASS saved rulings and the open page survive reading the same log again, no HTTP')
  // A new pull must select the recorder even when somebody else gained more.
  // Use the same synthetic players, never the user's real logs or settings.
  await click('.desktop-config')
  await click('[data-pop=all]')
  await desktop(({ options }) => options.pop === 'all')
  const followsSpaces = () => app.evaluate(({ BrowserWindow }) =>
    BrowserWindow.getAllWindows().find((w) => w.webContents.getURL().endsWith('Brief.html')).isVisibleOnAllWorkspaces())
  if (mac) assert.equal(await followsSpaces(), false)
  await click('[data-option=pinned]')
  await desktop(({ options }) => options.pinned)
  if (mac) assert.equal(await followsSpaces(), true)
  await click('.dialogHead button')
  const next = raidLog().replace(/^01\/0(\d)/gm, (_, day) => '01/0' + (+day + 5))
    .replaceAll('-00000000AA', '-00000000AC').split('\r\n')
  const player = (flag) => next.find((s) => s.includes('  SPELL_CAST_SUCCESS,Player-') && s.includes(',' + flag + ','))
    .split('  SPELL_CAST_SUCCESS,')[1].split(',').slice(0, 4).join(',')
  const recorder = player('0x511'), friend = player('0x514')
  await desktop(({ info }) => info.state === 'ready' && info.file === path.basename(watched))
  const last = next.findIndex((s) => s.includes('ENCOUNTER_END'))
  for (const [i, data] of [next.slice(1, last + 1), next.slice(last + 1)].entries()) {
    const end = data.pop()
    const gain = (unit, id, fields) => end.split('  ')[0] + '  SPELL_ENERGIZE,' +
      unit + ',' + unit + ',' + id + ',"测试回蓝",1,' + fields + ',0,6000'
    data.push(gain(recorder, 17531, i ? '1836,4' : '1500,0'), gain(recorder, 450554, '0,200'),
      gain(friend, 17531, '2200,0'), end)
    // After a wipe and after a kill the first thing to see is how the pull went.
    await click('nav [data-tab=team]', pocket)
    await appendFile(watched, data.join('\r\n') + '\r\n')
    await wait('nav [data-tab=cause][aria-pressed=true]', pocket)
    assert.equal(await pocket.locator(i ? 'header .kill' : 'header .wipe').count(), 1)
    await click('nav [data-tab=mana]', pocket)
    const [gained, waste] = await pocket.locator('.figures dd').allInnerTexts()
    assert.deepEqual([gained, waste], i ? ['1,836', '204'] : ['1,500', '200'])
    assert.match(await el('.mana-picker option:checked', pocket).innerText(), /记录者.*同名-测试甲/)
    assert.equal(await pocket.locator('.quick-mana tbody button').count(), 2)
    assert.equal(await pocket.locator('.quick-mana tbody img').count(), 2)
    assert.equal(await pocket.locator('.quick-mana tbody tr:last-child b').innerText(), '0')
    await ss(i ? 'mana-kill' : 'mana-wipe', pocket)
    await el('.mana-picker select', pocket).selectOption('-1')
    await wait('.quick-mana tbody tr:first-child:has-text("同名-测试乙")', pocket)
  }
  await click('.quick-mana tbody tr:has-text("记录者") button', pocket)
  await click('[data-section=mana]', pocket)
  await wait('.mana-member h3:has-text("同名-测试甲")')
  assert.match(await el('.mana-member > header').innerText(), /1,836/)
  // The last one of the list is in view when he is the one asked for.
  await el('.mana-picker select', pocket).selectOption({ label: '队员20-测试甲' })
  await click('[data-section=mana]', pocket)
  await wait('.mana-member h3:has-text("队员20-测试甲")')
  assert.ok(
    await el('.mana-scroll').evaluate((list) => {
      const [row, box] = [list.querySelector('[data-on]'), list].map((e) => e.getBoundingClientRect())
      return list.scrollTop > 0 && row.top >= box.top && row.bottom <= box.bottom
    }),
  )
  // A recorder without mana of his own has nothing to look at. The team stands in for him.
  const brief = await pocket.evaluate(async () => (await window.pocket.command({ type: 'ready' })).brief)
  const { recorder: mine, rows } = brief.mana
  const other = brief.id + '-other'
  await main.evaluate((data) => window.lens.brief({ data, notify: false }), {
    ...brief,
    id: other,
    fights: [{ ...brief.fights[0], id: other }],
    mana: { ...brief.mana, rows: rows.filter((x) => x.member !== mine) },
  })
  await wait('.mana-picker .name:text-is("团队排行")', pocket)
  assert.equal(await pocket.locator('.quick-mana tbody tr').count(), rows.length - 1)
  if (mac) {
    await main.evaluate(() => window.lens.desktopSettings({ pop: 'off' }))
    assert.equal(await followsSpaces(), true)
    await main.evaluate(() => window.lens.desktopSettings({ pinned: false }))
    assert.equal(await followsSpaces(), false)
  }
  assert.deepEqual(errors, [])
  console.log('PASS automatic mana on live wipe and kill, cap, ranking and link to the recorder')
} catch (e) {
  console.log('Errors', errors)
  if (main)
    console.log(
      'Main',
      (
        await main
          .locator('body')
          .innerText({ timeout: 1800 })
          .catch(() => '')
      ).slice(0, 380),
    )
  if (pocket)
    console.log(
      'Brief',
      (
        await pocket
          .locator('body')
          .innerText({ timeout: 1800 })
          .catch(() => '')
      ).slice(0, 250),
    )
  throw e
} finally {
  // A window with something unsaved asks before it closes, which would hide the failure behind a hang.
  await app
    ?.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().forEach((w) => w.destroy()))
    .catch(() => {})
  await app?.close()
  if (
    path.dirname(temp) === path.resolve(tmpdir()) &&
    path.basename(temp).startsWith('ForeverLens-follow-')
  )
    await rm(temp, { recursive: true, force: true, maxRetries: 5, retryDelay: 500 }).catch(() => {})
}
