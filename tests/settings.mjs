// Run after npm run build. The page in a browser, with a stand-in for the desktop program.
import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import path from 'node:path'
import { gzipSync } from 'node:zlib'
import { raidLog } from './fixture.ts'
import { parseLog } from '../src/parser.ts'

const url = new URL('../dist/ForeverLens.html', import.meta.url).href
const shots = process.env.FL_TEST_SHOTS
if (shots) await mkdir(shots, { recursive: true })
const browser = await chromium.launch({
  ...(process.env.FL_BROWSER ? { executablePath: process.env.FL_BROWSER } : { channel: 'msedge' }),
  headless: true,
  args: ['--disable-background-networking'],
})
const first = 'WoWCombatLog-010126_235945.txt'
const second = 'WoWCombatLog-010226_000056.txt'
const third = 'WoWCombatLog-010526_000056.txt'
const options = {
  directory: '/Games/World of Warcraft/_forever_/Logs',
  enabled: true, autoPop: false, manaPop: false, follow: true, tray: true, pinned: true,
  mainKey: 'Control+Shift+F10', briefKey: 'Control+Shift+F9', mainOK: true, briefOK: true,
  textSize: 1, locale: 'zh-CN', newVersion: '', keptSettings: '', lastError: '',
  oldAddons: { folders: [], size: 0 },
  addon: { state: 'current', version: '1.5.1' },
}
const ready = {
  state: 'ready', file: first, read: 4096, total: 4096, lines: 2048, advanced: true, changed: 1,
}
/** Runs in the page before anything else. `desk` is the way in for the test. */
function install(state) {
  const heard = {}
  const on = (name) => (receive) => {
    const all = (heard[name] ??= new Set())
    all.add(receive)
    return () => all.delete(receive)
  }
  const desk = (window.desk = {
    state,
    calls: [],
    refuses: {},
    logs: state.logs ?? (state.info.file ? [{ file: state.info.file, size: 4096, changed: 1 }] : []),
    record: '',
    set({ options = {}, info = {}, compressed, update }) {
      if (update) {
        state.update = update
        for (const receive of heard.appUpdate ?? []) receive(structuredClone(update))
      }
      state.options = { ...state.options, ...options }
      state.info = { ...state.info, ...info }
      for (const receive of heard.updates ?? []) receive(structuredClone({ ...state, compressed }))
    },
  })
  const call = (name, answer = () => state) => async (value) => {
    desk.calls.push(value === undefined ? [name] : [name, value])
    if (desk.refuses[name]) throw Error(desk.refuses[name])
    return structuredClone(answer(value))
  }
  const nothing = () => undefined
  window.lens = {
    ...(state.update && {
      updateStatus: call('updateStatus', () => state.update),
      onUpdate: on('appUpdate'),
      updateAction: call('updateAction', () => state.update),
    }),
    systemLanguages: ['zh-CN'],
    desktop: call('desktop'),
    desktopSettings: call('desktopSettings', (patch) => {
      desk.set({ options: patch })
      return state
    }),
    rescan: call('rescan'),
    addonAction: call('addonAction'),
    directory: call('directory'),
    logs: call('logs', () => desk.logs),
    readLog: call('readLog', nothing),
    watchLog: call('watchLog', nothing),
    noteError: call('noteError', nothing),
    errorRecord: call('errorRecord', () => desk.record),
    openFile: call('openFile', nothing),
    quick: call('quick', nothing),
    brief: call('brief', nothing),
    unsaved: call('unsaved', nothing),
    leave: call('leave', nothing),
    crash: call('crash', () => ({ count: 0, memory: false, lost: false })),
    reference: call('reference', nothing),
    settings: call('settings', () => ({ base: '', model: '', hasKey: false, stored: false })),
    updates: on('updates'),
    onLog: on('log'),
    onLink: on('link'),
    onSelect: on('select'),
    onSettings: on('settings'),
    onSaveAndLeave: on('save'),
    onDownloadEnd: on('download'),
  }
}
/** What the program sends when the nth pull of the watched log is over. */
const pull = (file, n) => {
  const book = parseLog(raidLog(20), file)
  const fights = book.fights.slice(n - 1, n)
  const feed = [{ file, book: { ...book, fights }, fresh: fights.map((f) => f.id), reset: false }]
  return gzipSync(JSON.stringify(feed)).toString('base64')
}
const problems = []
/** A page of its own for every scene, so that none leaves anything behind for the next. */
async function open({ lang = 'zh-CN', light = false, width = 1280, height = 860, mac = false, desktop = true, ...state } = {}) {
  const context = await browser.newContext({
    viewport: { width, height }, locale: 'zh-CN', deviceScaleFactor: shots ? 2 : 1, reducedMotion: 'reduce',
  })
  const page = await context.newPage()
  page.setDefaultTimeout(12000)
  page.on('pageerror', (e) => problems.push(e.message))
  await page.route(/^https?:/, (route) => {
    problems.push(route.request().url().split('?')[0])
    return route.abort()
  })
  await page.addInitScript(
    ({ lang, light, mac }) => {
      localStorage.setItem('foreverlens.language', lang)
      localStorage.setItem('foreverlens.theme', light ? 'light' : 'dark')
      Object.defineProperty(navigator, 'platform', { value: mac ? 'MacIntel' : 'Win32' })
      Object.defineProperty(navigator, 'clipboard', {
        value: { writeText: async (text) => {
          if (window.noClipboard) throw Error('denied')
          window.copied = text
        } },
      })
    },
    { lang, light, mac },
  )
  if (desktop)
    await page.addInitScript(install, {
      generation: 1,
      options: { ...options, locale: lang, ...state.options },
      info: { ...ready, ...state.info },
      logs: state.logs,
      update: state.update,
    })
  await page.goto(url)
  const at = (s) => page.locator(s).first()
  await at('.home-page').waitFor()
  return {
    page,
    at,
    set: (patch) => page.evaluate((patch) => window.desk.set(patch), patch),
    calls: (name) => page.evaluate((name) => window.desk.calls.filter(([x]) => x === name), name),
    settings: async () => {
      await at('.desktop-config').click()
      await at('.desktop-body').waitFor()
    },
    shot: async (name, target = page) => {
      if (shots) await target.screenshot({ path: path.join(shots, name + '.png') })
    },
    /** No Chinese may be left on an English page. File names are the player's own. */
    english: async (where = 'body') =>
      assert.doesNotMatch(
        await at(where).evaluate((el) => {
          const copy = el.cloneNode(true)
          for (const raw of copy.querySelectorAll('[data-raw], script, style, select')) raw.remove()
          const said = [...copy.querySelectorAll('[title], [aria-label]')]
          return [copy.textContent, ...said.flatMap((x) => [x.title, x.getAttribute('aria-label') ?? ''])].join('\n')
        }),
        /\p{Script=Han}/u,
      ),
    close: () => context.close(),
  }
}

try {
  // The strip names the section on screen, whether it was scrolled there or picked.
  {
    const { page, at, settings, shot, close } = await open()
    assert.equal(await at('.desktop-config').innerText(), '设置')
    await settings()
    assert.equal(await page.getByRole('dialog', { name: '设置' }).count(), 1)
    const here = () => page.locator('.ctrl-jumps [aria-current]').allInnerTexts()
    const names = await page.locator('.ctrl-jumps button').allInnerTexts()
    assert.deepEqual(names, ['日志', '插件', '显示模块', '快捷键', '窗口行为', '本机存档', '关于'])
    assert.deepEqual(await here(), ['日志'])
    await shot('settings-top')
    for (const name of [...names, ...names.toReversed()]) {
      await at('.ctrl-jumps button:text-is("' + name + '")').click()
      await page.waitForTimeout(60)
      assert.deepEqual(await here(), [name])
      const focused = await page.evaluate(() => document.activeElement.id)
      assert.equal(focused, await at('.ctrl-jumps [aria-current]').getAttribute('aria-controls'))
    }
    const passed = await at('.desktop-body').evaluate(async (box) => {
      const seen = []
      for (box.scrollTop = 0; ; box.scrollTop += 12) {
        await new Promise((next) => requestAnimationFrame(() => requestAnimationFrame(next)))
        const now = document.querySelector('.ctrl-jumps [aria-current]').innerText
        if (seen.at(-1) !== now) seen.push(now)
        if (box.scrollTop + box.clientHeight >= box.scrollHeight - 1) return seen
      }
    })
    assert.deepEqual(passed, names)
    // One look, and it is told apart by more than its colour.
    const line = await at('.ctrl-jumps [aria-current]').evaluate((el) => getComputedStyle(el, '::after').height)
    assert.equal(line, '2px')
    await at('.ctrl-jumps button:text-is("窗口行为")').click()
    await shot('settings-windows')
    const switches = await page
      .locator('#window-options [data-option]')
      .evaluateAll((all) => all.map((x) => x.dataset.option))
    assert.deepEqual(switches, ['manaPop', 'autoPop', 'pinned', 'tray'])
    // Nothing of the group stands above them.
    assert.equal(
      await at('#window-options').evaluate((el) => !!el.children[1].querySelector('[data-option=manaPop]')),
      true,
    )
    await close()
    console.log('PASS settings: one name, a strip that shows the place, quick-review switches first')
  }

  // Where the window can be seen is said with the switch that decides it.
  for (const mac of [true, false]) {
    const { at, settings, close } = await open({ mac })
    await settings()
    const note = (name) => at('label:has([data-option=' + name + '])').innerText()
    assert.equal((await note('pinned')).includes('所有桌面'), mac)
    assert.equal((await note('manaPop')).includes('所有桌面'), false)
    assert.equal((await note('pinned')).includes('无边框'), !mac)
    await close()
  }

  // The smallest window has room for all of it, with the longest notes and names.
  for (const [lang, light] of [['zh-CN', true], ['en', true], ['zh-TW', false]]) {
    const folders = ['ForeverLens', 'ForeverLens_BiS', 'ForeverLens_Journal']
      .flatMap((name) => ['1.5.1', '1.5.0', '1.3.2'].map((version) => name + '-' + version))
    const { page, at, settings, shot, english, close } = await open({
      lang, light, width: 1040, height: 720,
      options: {
        directory: '/Volumes/Games/' + 'World of Warcraft/'.repeat(6) + '_forever_/Logs',
        keptSettings: 'desktop-v5-20261227093000123.json', lastError: '2026-12-27 18:05',
        oldAddons: { folders, size: 2.4e9 }, mainOK: false,
        addon: { state: 'incomplete', version: '1.5.1', gaps: ['ForeverLens_Journal', 'ForeverLens_BiS', 'ForeverLens/Core.lua'] },
      },
    })
    await settings()
    const strip = await page.locator('.ctrl-jumps button').evaluateAll((all) =>
      new Set(all.map((x) => x.getBoundingClientRect().top)).size)
    assert.equal(strip, 1)
    const over = await at('.desktop-body').evaluate((box) =>
      [box, ...box.querySelectorAll(':scope *')]
        .filter((el) => el.clientWidth && el.scrollWidth > el.clientWidth + 1)
        .map((el) => el.className + ' ' + el.innerText.slice(0, 40)))
    assert.deepEqual(over, [])
    if (lang === 'en') await english('dialog')
    for (const [i, button] of (await page.locator('.ctrl-jumps button').all()).entries()) {
      await button.click()
      await page.waitForTimeout(60)
      // The section stands below the line of the strip, without its own right under that.
      const line = await page.evaluate(() => {
        const { top } = document.querySelector('.desktop-body').getBoundingClientRect()
        const { activeElement: section } = document
        return section.getBoundingClientRect().top + section.clientTop - top
      })
      assert.ok(line <= 0 || line > 8, lang + ' ' + i + ' ' + line)
      await shot('small-' + lang + '-' + i)
    }
    await close()
  }
  console.log('PASS settings fit the smallest window in every language')

  // Presets: the one that applies looks pressed, and leaves nothing but the reports.
  {
    const { page, at, settings, shot, close } = await open()
    await settings()
    const preset = (name) => at('.module-presets button:text-is("' + name + '")')
    const look = (name) => preset(name).evaluate((el) => getComputedStyle(el).backgroundColor)
    const [all, few] = ['全部显示', '仅留战报与回放']
    assert.notEqual(await look(all), await look(few))
    const pressed = await look(all)
    await preset(few).click()
    assert.equal(await page.locator('[data-module]:checked').count(), 0)
    await page.mouse.move(0, 0)
    assert.equal(await look(few), pressed)
    assert.notEqual(await look(all), pressed)
    await at('.ctrl-jumps button:text-is("显示模块")').click()
    await shot('settings-modules')
    await at('[data-module=loot]').click()
    assert.equal(await page.locator('.module-presets [aria-pressed=true]').count(), 0)
    await close()
    console.log('PASS module presets show which one applies')
  }

  // Two clients write at once. The other log is offered by name and only a click goes there.
  for (const lang of ['zh-CN', 'en']) {
    const { page, at, set, calls, shot, english, close } = await open({ lang, info: { other: second } })
    const offer = at('.other-log')
    assert.match(await offer.innerText(), lang === 'en' ? /^Watch 010226_000056$/ : /^改为监控 010226_000056$/)
    assert.deepEqual(await calls('watchLog'), [])
    await shot('two-logs-' + lang)
    await offer.click()
    assert.deepEqual(await calls('watchLog'), [['watchLog', second]])
    await page.evaluate(() => (window.desk.refuses.watchLog = '这份日志已不在列表里 / This log is no longer on the list.'))
    await offer.click()
    await at('.message:has-text("' + (lang === 'en' ? 'no longer on the list' : '已不在列表里') + '")').waitFor()
    // The name of a log says when somebody played.
    await at('[title="' + (lang === 'en' ? 'Hide player names' : '隐藏角色姓名') + '"]').click()
    assert.doesNotMatch(await at('.live-bar').innerText(), /0102/)
    if (lang === 'en') await english()
    await set({ info: { other: undefined, file: second } })
    await offer.waitFor({ state: 'detached' })
    await close()
  }
  console.log('PASS a second log is offered by name, not taken')

  // The end of a pull can be late. The window says why, and goes on at once.
  for (const lang of ['zh-CN', 'en']) {
    const { at, set, shot, english, close } = await open({ lang, info: { state: 'active' } })
    const state = at('.live-state')
    assert.equal(await state.innerText(), lang === 'en' ? 'Recording' : '战斗记录中')
    await set({ info: { state: 'held' } })
    const text = lang === 'en' ? 'Waiting for the rest of this fight' : '游戏还没写完这一场'
    await at('.live-state:text-is("' + text + '")').waitFor()
    assert.match(await state.getAttribute('title'), lang === 'en' ? /in batches/ : /分批写日志/)
    await shot('held-' + lang)
    if (lang === 'en') await english()
    await set({ info: { state: 'settling' } })
    await at('.live-state:not(.held)').waitFor()
    await close()
  }
  console.log('PASS a fight that the game holds back is named as such')

  const addon = async (state, extra = {}) => {
    const view = await open({ ...extra, options: { addon: state, ...extra.options } })
    await view.settings()
    await view.at('.ctrl-jumps [aria-controls=addon-options]').click()
    return { ...view, hint: await view.at('.addon-controls p').innerText() }
  }
  // A folder that is missing is put back with one click.
  for (const lang of ['zh-CN', 'en']) {
    const gaps = ['ForeverLens_BiS', 'ForeverLens/NOTICE', 'ForeverLens/Core.lua']
    const view = await addon({ state: 'incomplete', version: '1.5.1', gaps }, { lang })
    assert.match(view.hint, lang === 'en' ? /^Missing: ForeverLens_BiS and 2 more\./ : /^缺少 ForeverLens_BiS 等 3 项。/)
    await view.shot('addon-incomplete-' + lang)
    await view.at('.addon-install:text-is("' + (lang === 'en' ? 'Repair' : '修复') + '")').click()
    assert.deepEqual(await view.calls('addonAction'), [['addonAction', 'repair']])
    if (lang === 'en') await view.english('.desktop-body')
    await view.close()
  }
  // Each dead end names its way out.
  const ways = [
    [{ state: 'incomplete', gaps: ['ForeverLens_BiS'] }, /^缺少 ForeverLens_BiS。/, /^Missing: ForeverLens_BiS\. /],
    [{ state: 'unavailable', link: 'AddOns' }, /AddOns 是指向别处的链接.*查看随附插件/, /AddOns is a link.*bundled addon/],
    [{ state: 'unavailable', link: 'Logs' }, /Logs 是指向别处的链接.*选它指向的/, /Logs is a link.*Pick the folder/],
    [{ state: 'unavailable' }, /_forever_ 文件夹/, /_forever_ folder/],
    [{ state: 'different', link: 'ForeverLens_BiS' }, /ForeverLens_BiS 是指向别处的链接.*删掉这个链接/, /is a link.*Delete the link/],
    [{ state: 'different', file: 'ForeverLens/Core.lua' }, /和随附的不一样.*删掉 AddOns 里的.*再安装/, /not the bundled one.*delete.*install/],
    [{ state: 'older', expectedVersion: '1.5.1', version: '1.5.1' }, /较早的 v1\.5\.1/, /earlier build of v1\.5\.1/],
    [{ state: 'older', expectedVersion: '1.5.1', version: '1.3.2' }, /可更新到 v1\.5\.1，含攻略和配装/, /Update to v1\.5\.1, with/],
  ]
  for (const lang of ['zh-CN', 'en']) {
    const view = await addon({ state: 'missing', version: '' }, { lang })
    for (const [i, [state, zh, en]] of ways.entries()) {
      await view.set({ options: { addon: { version: '1.5.1', ...state } } })
      await view.at('[data-addon=' + state.state + ']').waitFor()
      const hint = view.at('.addon-controls p')
      await assert.doesNotReject(async () => {
        for (let tries = 0; !(lang === 'en' ? en : zh).test(await hint.innerText()); tries++) {
          if (tries > 40) throw Error('Said: ' + (await hint.innerText()))
          await view.page.waitForTimeout(25)
        }
      })
      const button = lang === 'en' ? 'Show bundled addon' : '查看随附插件'
      if (state.link === 'AddOns')
        assert.equal(await view.page.locator('button:text-is("' + button + '")').count(), 1)
      if (lang === 'en') await view.english('.desktop-body')
      await view.shot('addon-way-' + i + '-' + lang)
    }
    await view.close()
  }
  console.log('PASS addon: repair, links and changed files each say what to do')

  // What updates have left behind is named with its size, and goes only with the click.
  for (const [lang, mac, label] of [
    ['zh-CN', false, '移到回收站'], ['zh-CN', true, '移到废纸篓'], ['en', false, 'Move to Recycle Bin'], ['en', true, 'Move to Trash'],
  ]) {
    const folders = ['ForeverLens-1.5.0', 'ForeverLens_Journal-1.5.0', 'ForeverLens_BiS-1.5.0', 'ForeverLens-1.3.2']
    const view = await addon(
      { state: 'current', version: '1.5.1', updated: true },
      { lang, mac, options: { oldAddons: { folders, size: 85800000 } } },
    )
    const row = await view.at('.old-addons').innerText()
    for (const name of [...folders, '81.8 MB']) assert.ok(row.includes(name), row)
    assert.deepEqual(await view.calls('addonAction'), [])
    if (!mac) await view.shot('addon-replaced-' + lang)
    await view.at('.old-addons button:text-is("' + label + '")').click()
    assert.deepEqual(await view.calls('addonAction'), [['addonAction', 'clear']])
    await view.page.evaluate(() => (window.desk.refuses.addonAction = '没能移走 / Not moved.'))
    await view.at('.old-addons button').click()
    await view.at('.desktop-body [role=alert]:text-is("' + (lang === 'en' ? 'Not moved.' : '没能移走') + '")').waitFor()
    if (lang === 'en') await view.english('.desktop-body')
    await view.set({ options: { oldAddons: { folders: [], size: 0 } } })
    await view.at('.old-addons').waitFor({ state: 'detached' })
    await view.close()
  }
  console.log('PASS replaced addon folders: size, names, bin on request')

  // The bar above the page has room for everything at once in the smallest window.
  for (const [lang, light] of [['zh-CN', false], ['en', true]]) {
    const update = { mode: 'auto', current: '1.5.1', version: '1.6.0', size: 200000000 }
    const { page, at, set, shot, calls, english, close } = await open({
      lang, light, width: 1040, height: 720,
      options: { newVersion: '1.6.0', follow: false }, info: { other: second },
      update: { ...update, phase: 'available' },
    })
    await set({ compressed: pull(first, 1) })
    await at('.home-resume').click()
    await set({ info: { state: 'held' }, compressed: pull(first, 2) })
    await at('.latest-pull').waitFor()
    await shot('bar-full-' + lang)
    // Only the name of a boss may be shortened, and what it is about stays in front of it.
    const cut = await at('.live-bar').evaluate((bar) => {
      const right = bar.querySelector('.wrap').getBoundingClientRect().right
      return [...bar.querySelectorAll('.wrap > *')]
        .filter((el) => el.scrollWidth > el.clientWidth + 1 || el.getBoundingClientRect().right > right + 1)
        .map((el) => el.className)
    })
    assert.deepEqual(cut, [])
    assert.ok((await at('.latest-pull span').boundingBox()).width > 80)
    const rows = await page.locator('.live-bar .wrap > :visible').evaluateAll((all) =>
      all.map((el) => el.getBoundingClientRect()).filter((r) => r.width).map((r) => [Math.round(r.left), Math.round(r.right)]))
    for (const [i, [left]] of rows.entries()) assert.ok(!i || left >= rows[i - 1][1], JSON.stringify(rows))
    assert.equal(await page.locator('.new-version, .desktop-update').count(), 1)
    await set({ update: { ...update, phase: 'downloading', received: 132000000 } })
    await at('.desktop-update:has-text("66%")').click()
    await at('#about-options:focus').waitFor()
    await at('#update-options[data-phase=downloading]').waitFor()
    assert.equal(await at('.update-progress progress').getAttribute('value'), '132000000')
    await shot('desktop-download-' + lang)
    await set({ update: { ...update, phase: 'ready' } })
    await at('[data-update=install]').waitFor()
    assert.equal(await page.locator('.update-progress').count(), 0)
    assert.equal(await at('#update-options').evaluate((el) => el.scrollWidth <= el.clientWidth + 1), true)
    if (lang === 'en') await english('#update-options')
    await shot('desktop-ready-' + lang)
    assert.deepEqual(await calls('updateAction'), [])
    await at('[data-update=install]').click()
    assert.deepEqual(await calls('updateAction'), [['updateAction', 'install']])
    await close()
  }
  console.log('PASS the bar holds every offer at once at the smallest size')

  // Settings that could not be read are named until something is set again.
  for (const lang of ['zh-CN', 'en']) {
    const keptSettings = 'desktop-v5-20261227093000123.json'
    const { at, set, calls, settings, shot, english, close } = await open({
      lang, options: { keptSettings, directory: '', enabled: false }, info: { state: 'off', file: '' },
    })
    const said = lang === 'en' ? 'The settings file could not be read' : '设置文件读不出来'
    await at('.home-start:has-text("' + said + '")').waitFor()
    await shot('settings-lost-home-' + lang)
    await settings()
    assert.ok((await at('.kept-settings').innerText()).includes(keptSettings))
    await shot('settings-lost-' + lang)
    await at('.kept-settings button').click()
    assert.deepEqual(await calls('openFile'), [['openFile', 'settings']])
    if (lang === 'en') await english()
    await set({ options: { keptSettings: '' } })
    await at('.kept-settings').waitFor({ state: 'detached' })
    await at('.dialogHead button').click()
    // With a fight open there is no start page to say it.
    await set({ options: { follow: false }, info: { state: 'ready', file: first }, compressed: pull(first, 1) })
    await at('.home-current:not(.home-start)').waitFor()
    assert.equal(await at('.notices').innerText(), '')
    await set({ options: { keptSettings } })
    await at('.message:has-text("' + said + '")').waitFor()
    if (lang === 'en') await english('.notices')
    await close()
  }
  console.log('PASS damaged settings: said on the page, kept file shown on request')

  // Errors of the page go to the local record. The player can open and copy it.
  for (const lang of ['zh-CN', 'en']) {
    const { page, at, set, calls, settings, shot, english, close } = await open({ lang })
    await settings()
    assert.equal(await page.locator('.error-record').count(), 0)
    await page.evaluate(() => {
      setTimeout(() => { throw new RangeError('Invalid time value') })
      Promise.reject('just a string')
      Promise.reject(new DOMException('The user aborted a request.', 'AbortError'))
    })
    await page.waitForFunction(() => window.desk.calls.filter(([x]) => x === 'noteError').length === 2)
    const noted = (await calls('noteError')).map(([, { name, message, stack }]) => [name, message, typeof stack])
    assert.deepEqual(noted.sort(), [
      ['Error', 'just a string', 'string'], ['RangeError', 'Invalid time value', 'string'],
    ])
    assert.equal(problems.splice(0).length > 0, true)
    await set({ options: { lastError: '2026-12-27 18:05' } })
    await at('.ctrl-jumps [aria-controls=about-options]').click()
    assert.match(await at('.error-record').innerText(), /2026-12-27 18:05/)
    await shot('error-record-' + lang)
    await page.evaluate(() => (window.desk.record = '2026-12-27 18:05:35 · page\nRangeError'))
    const [copy, copied, show] = lang === 'en' ? ['Copy', 'Copied', 'Open'] : ['复制', '已复制', '打开']
    await at('.error-record button:text-is("' + copy + '")').click()
    await at('.error-record button:text-is("' + copied + '")').waitFor()
    assert.equal(await page.evaluate(() => window.copied), '2026-12-27 18:05:35 · page\nRangeError')
    await at('.error-record button:text-is("' + show + '")').click()
    assert.deepEqual(await calls('openFile'), [['openFile', 'errors']])
    await at('.error-record button:text-is("' + copy + '")').waitFor()
    await page.evaluate(() => (window.noClipboard = true))
    await at('.error-record button').click()
    await at('.desktop-body [role=alert]').waitFor()
    if (lang === 'en') await english('.desktop-body')
    await close()
  }
  console.log('PASS error record: written for what nothing catches, opened and copied by the player')

  // The start opens the evening that was looked at last, whatever number of files it fills. The
  // others stay closed, and each place that would look cut off leads to them.
  {
    const lines = raidLog(20)
    const logs = [
      [first, lines],
      // Goes on with the same evening, three hours later.
      [second, lines.replace(/^01\/01\/2026 23/gm, '01/02/2026 02').replace(/^01\/02\/2026 00/gm, '01/02/2026 03')],
      [third, lines.replace(/^01\/0(\d)/gm, (_, day) => '01/0' + (+day + 4))],
    ].map(([name, text], i) => ({
      name, mimeType: 'text/plain', buffer: Buffer.from(text.replaceAll('-00000000AA', '-00000000A' + i)),
    }))
    const view = await open({
      info: { state: 'waiting', file: '' },
      // The first has grown since it was read. The third is no longer among the newest ones.
      logs: [
        { file: second, size: logs[1].buffer.length, changed: 1 },
        { file: first, size: logs[0].buffer.length + 900, changed: 1 },
      ],
    })
    const { page, at, calls, settings, shot, english, close } = view
    await page.addInitScript(() => {
      const { getAll } = IDBObjectStore.prototype
      window.readings = []
      IDBObjectStore.prototype.getAll = function (range) {
        window.readings.push(range?.lower.join())
        return getAll.call(this, range)
      }
    })
    const readings = () => page.evaluate(() => window.readings.splice(0))
    const reload = async () => {
      await page.reload()
      await at('.home-current:not(.home-start)').waitFor()
    }
    const save = async () => {
      await at('button[title="另存个人复盘"]').click()
      await at('dialog .credits .gold').click()
      await at('.message:has-text("已保存到本机")').waitFor()
      await reload()
    }
    const link = (where, n) => at(where + ' .more-saved:text-is("另有 ' + n + ' 份存档")')
    await at('input[type=file]').setInputFiles(logs)
    await at('.message:has-text("已读取 3 份日志")').waitFor()
    await save()
    assert.deepEqual(await readings(), ['log', 'fight,' + third])

    // Saved and closed counts as read, as far as it was read. A click opens what is saved.
    const row = (file) => at('[data-log="' + file + '"]')
    const states = await page.locator('.home-log').evaluateAll((all) =>
      all.map((x) => [x.dataset.log, x.dataset.state, x.querySelector('small').innerText.split(' · ')[1]]))
    assert.deepEqual(states, [[second, 'read', '2 次首领战'], [first, 'new', '2 次首领战']])
    assert.equal(await page.locator('.home-logs .more-saved').count(), 0)
    await shot('saved-home')
    await row(second).click()
    await at('.home-current:has-text("01/02 03:00")').waitFor()
    assert.deepEqual(await readings(), ['fight,' + second])
    assert.deepEqual(await calls('readLog'), [])
    // The rest of one that has grown is read after that.
    await row(first).click()
    await at('.home-current:has-text("01/02 00:00")').waitFor()
    assert.deepEqual(await calls('readLog'), [['readLog', first]])

    await reload()
    await at('nav [data-page=night]').click()
    await link('main', 2).waitFor()
    await page.evaluate(() => scrollTo(0, document.documentElement.scrollHeight))
    const end = await link('main', 2).boundingBox()
    assert.ok(860 - end.y - end.height >= 32, JSON.stringify(end))
    await shot('saved-night')
    await at('button[title="战斗列表"]').click()
    await link('dialog', 2).waitFor()
    await shot('saved-library')
    await link('dialog', 2).click()
    await at('.saved-logs').waitFor()
    await page.waitForTimeout(60)
    const box = await at('.saved-logs').boundingBox()
    assert.ok(box.y > 0 && box.y + box.height < 860, JSON.stringify(box))
    assert.equal(await at('.ctrl-jumps [aria-current]').innerText(), '本机存档')
    await shot('saved-list')
    await readings()
    await at('.saved-logs button[aria-label="打开 2026-01-02 02:59"]').click()
    // It opens like an import, on the last boss of that log.
    await at('.app[data-view=summary]:has-text("03:00:45")').waitFor()
    assert.equal(await page.locator('dialog').count(), 0)
    assert.deepEqual(await readings(), ['fight,' + second])

    // The logs that are closed stay as they were saved. Next time both files of this evening open.
    await save()
    assert.deepEqual(await readings(), ['log', 'fight,' + first, 'fight,' + second])
    await link('.home-logs', 1).waitFor()
    await shot('saved-home-more')
    await at('.lang-btn').selectOption('en')
    await at('.theme-btn').click()
    await at('.home-logs .more-saved:text-is("1 more saved log")').click()
    await page.waitForTimeout(60)
    await english('.saved-logs')
    await shot('saved-list-en')
    await at('.dialogHead button').click()
    await at('.lang-btn').selectOption('zh-CN')
    await at('.theme-btn').click()

    // Once nothing of the evening is left, the one before comes up, not the demo.
    await settings()
    for (const day of ['2026-01-02', '2026-01-01']) {
      const log = '.saved-logs li:has-text("' + day + '")'
      await at(log + ' button:has-text("移除")').click()
      await at(log + ' button:text-is("确认移除")').click()
      await at(log).waitFor({ state: 'detached' })
    }
    await at('.dialogHead button').click()
    await at('.home-current:has-text("01/06 00:00")').waitFor()
    await close()
    console.log('PASS archive: one evening at the start, the others a click away')
  }

  // Whoever is about to hand over a log reads where it stays.
  for (const lang of ['zh-CN', 'en'])
    for (const desktop of [false, true]) {
      const { at, shot, english, close } = await open({
        lang, desktop, options: { directory: '', enabled: false }, info: { state: 'off', file: '' },
      })
      const line = lang === 'en' ? 'Logs are read on this computer only' : '日志只在这台电脑上解析'
      await at('.home-start p:text-is("' + line + '")').waitFor()
      await shot('import-' + (desktop ? 'desktop-' : 'browser-') + lang)
      if (lang === 'en') await english('.home-start')
      await close()
    }

  // An import shows which log it reads and how far it is. What came of it stands on the tool bar.
  for (const [lang, light] of [['zh-CN', false], ['en', true]]) {
    const { page, at, shot, english, close } = await open({ lang, light, desktop: false })
    const log = raidLog(20)
    const rest = (log.slice(0, 18) + '  ZONE_CHANGE,0,"",0\r\n').repeat(600000)
    const buffer = Buffer.from(log + '\r\n' + rest)
    await page.evaluate(() => {
      // The reading waits at a third for a look at the window.
      const { set } = Object.getOwnPropertyDescriptor(Worker.prototype, 'onmessage')
      const seen = new Promise((go) => (window.goOn = go))
      Object.defineProperty(Worker.prototype, 'onmessage', {
        set(receive) {
          let line = Promise.resolve()
          set.call(this, (e) => {
            line = line.then(() => e.data.progress > 0.33 && seen).then(() => receive(e))
          })
        },
      })
      window.parts = []
      new MutationObserver(() => {
        const bar = document.querySelector('.cover [role=progressbar]')
        if (bar) parts.push([+bar.ariaValueNow, document.querySelector('.reading-log').innerText])
      }).observe(document.body, { subtree: true, childList: true, attributes: true })
    })
    await at('input[type=file]').setInputFiles({ name: first, mimeType: 'text/plain', buffer })
    await page.waitForFunction(() => window.parts.some(([part]) => part > 25))
    await shot('import-reading-' + lang)
    await page.evaluate(() => window.goOn())
    await at('.message').waitFor()
    assert.equal(await page.locator('.cover').count(), 0)
    const parts = await page.evaluate(() => window.parts)
    const numbers = parts.map(([part]) => part)
    assert.deepEqual(numbers, [...numbers].sort((a, b) => a - b))
    assert.ok(new Set(numbers).size > 2, numbers.join())
    for (const [part, text] of parts) assert.ok(text.includes(first) && text.includes(part + '%'), text)

    const height = () => page.evaluate(() => document.documentElement.scrollHeight)
    /** The page takes a moment to choose the layout for a new width. */
    const resize = async (width, layout) => {
      await page.setViewportSize({ width, height: 860 })
      await at('.app[data-layout=' + layout + ']').waitFor()
    }
    const place = () => page.evaluate(() => {
      const box = document.querySelector('.notices > *').getBoundingClientRect()
      const under = [...document.querySelectorAll('button, a, select, input')].filter((el) => {
        const { left, right, top, bottom, width } = el.getBoundingClientRect()
        const across = left < box.right && right > box.left && top < box.bottom && bottom > box.top
        return width && across && !el.matches('.notices *, .skip-main')
      })
      return {
        top: box.top, inside: box.left >= 0 && box.right <= innerWidth,
        under: under.map((el) => el.className || el.innerText),
      }
    })
    // Neither the buttons of the bar nor the ones of the fight are under it. The smallest window
    // gives the end of the search.
    for (const [width, layout] of [[1040, 'compact'], [1600, 'wide'], [2560, 'wide'], [1280, 'compact']]) {
      await resize(width, layout)
      const { top, under } = await place()
      assert.ok(top > 0 && top < 20, lang + ' ' + width + ' ' + top)
      assert.deepEqual(under, width > 1040 ? [] : ['workspace-search'], lang + ' ' + width)
    }
    await shot('import-done-' + lang)
    const before = await height()
    await page.evaluate(() => scrollTo(0, 500))
    await page.waitForTimeout(60)
    const { top } = await place()
    assert.ok(top > 0 && top < 20, lang + ' ' + top)
    await at('.message').click()
    await at('.message').waitFor({ state: 'detached' })
    // It took no room, so nothing jumps when it goes.
    assert.equal(await height(), before)
    await page.evaluate(() => scrollTo(0, 0))

    await at('input[type=file]').setInputFiles(
      ['notes.txt', 'WoWCombatLog-notes.txt'].map((name) => ({ name, mimeType: 'text/plain', buffer: Buffer.from('synthetic') })),
    )
    await at('.import-report').waitFor()
    const [named, unnamed] = await page.locator('.import-report li span').allInnerTexts()
    assert.match(named, lang === 'en' ? /File names start with WoWCombatLog/ : /文件名以 WoWCombatLog 开头/)
    assert.doesNotMatch(unnamed, lang === 'en' ? /start with/ : /开头/)
    assert.deepEqual((await place()).under, ['workspace-search'])
    await resize(412, 'top')
    assert.ok((await place()).inside)
    await shot('import-refused-narrow-' + lang)
    await resize(1280, 'compact')
    await shot('import-refused-' + lang)
    if (lang === 'en') await english('.notices')
    // With names hidden, a file name would still tell the evening.
    await at('[title="' + (lang === 'en' ? 'Hide player names' : '隐藏角色姓名') + '"]').click()
    await page.evaluate(() => (window.parts.length = 0))
    await at('input[type=file]').setInputFiles({ name: second, mimeType: 'text/plain', buffer })
    await at('.message').waitFor()
    assert.ok((await page.evaluate(() => window.parts)).every(([, text]) => !text.includes('0102')))
    await close()
  }
  console.log('PASS import: where logs stay, what is read, both reasons, messages out of the way')

  assert.deepEqual(problems, [])
} finally {
  await browser.close()
}
