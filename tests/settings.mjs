// Run after npm run build. The page in a browser, with a stand-in for the desktop program.
import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
import { mkdir, readFile } from 'node:fs/promises'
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
  enabled: true, pop: 'off', follow: true, tray: true, pinned: true,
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
    set({ options = {}, info = {}, compressed, update, content }) {
      if (content) {
        state.content = content
        for (const receive of heard.content ?? []) receive(structuredClone(content))
      }
      if (update) {
        state.update = update
        for (const receive of heard.appUpdate ?? []) receive(structuredClone(update))
      }
      state.options = { ...state.options, ...options }
      state.info = { ...state.info, ...info }
      for (const receive of heard.updates ?? []) receive(structuredClone({ ...state, compressed }))
    },
    write(text) {
      for (const receive of heard.answer ?? []) receive(text)
    },
    /** What the program says while it reads a log that is not the watched one. */
    log(info, compressed) {
      for (const receive of heard.log ?? []) receive(structuredClone({ info, compressed }))
    },
  })
  const call = (name, answer = () => state) => async (value) => {
    desk.calls.push(value === undefined ? [name] : [name, value])
    if (desk.refuses[name]) throw Error(desk.refuses[name])
    return structuredClone(answer(value))
  }
  const nothing = () => undefined
  window.lens = {
    // The program answers with nothing where it cannot update itself.
    updateStatus: call('updateStatus', () => state.update ?? null),
    onUpdate: on('appUpdate'),
    updateAction: call('updateAction', () => state.update),
    ...(state.content && {
      contentStatus: call('contentStatus', () => state.content),
      onContent: on('content'),
      contentAction: call('contentAction', () => ({ ...state.content, error: desk.blocked ?? state.content.error })),
    }),
    // Newer tables, which take the place of the page's own before the app reads them.
    content: () => state.tables ?? null,
    contentFailed: call('contentFailed', () => !!state.tables),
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
    diagnostics: call('diagnostics', () => ({
      version: '9.9.9', system: 'Windows 11 (10.0.26100) x64', memory: 16, errors: desk.record,
    })),
    openFile: call('openFile', nothing),
    quick: call('quick', nothing),
    brief: call('brief', nothing),
    unsaved: call('unsaved', nothing),
    leave: call('leave', nothing),
    crash: call('crash', () => ({ count: 0, memory: false, lost: false, ...state.crash })),
    reference: call('reference', nothing),
    settings: call('settings', () => state.model ?? { base: '', model: '', hasKey: false, stored: false }),
    // The answer comes when the test says so.
    ask: async () => new Promise((resolve, reject) => Object.assign(desk, { answer: resolve, stop: reject })),
    cancel: async () => desk.stop?.(Error('已停止请求。')),
    onAnswer: on('answer'),
    updates: on('updates'),
    onLog: on('log'),
    onLink: on('link'),
    onSelect: on('select'),
    onSettings: on('settings'),
    onSaveAndLeave: on('save'),
    onDownloadEnd: on('download'),
  }
}
/** What the program sends when the nth pull of the watched log is over, or has been read later. */
const pull = (file, n, now = true) => {
  const book = parseLog(raidLog(20), file)
  const fights = book.fights.slice(n - 1, n)
  const feed = [{ file, book: { ...book, fights }, fresh: now ? fights.map((f) => f.id) : [], reset: false }]
  return gzipSync(JSON.stringify(feed)).toString('base64')
}
const problems = []
/** A page of its own for every scene, so that none leaves anything behind for the next. */
async function open({
  lang = 'zh-CN', light = false, width = 1280, height = 860, mac = false, desktop = true, starts = true, ...state
} = {}) {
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
      model: state.model,
      content: state.content,
      tables: state.tables,
      crash: state.crash,
    })
  await page.goto(url)
  const at = (s) => page.locator(s).first()
  if (starts) await at('.home-page').waitFor()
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
    const { page, at, calls, settings, shot, close } = await open()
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
    assert.deepEqual(switches, ['pinned', 'tray'])
    // Nothing of the group stands above them.
    assert.equal(
      await at('#window-options').evaluate((el) => !!el.children[1].querySelector('[data-pop=all]')),
      true,
    )
    // One question with three answers, in the words of the addon.
    const pop = page.locator('#window-options [data-pop]')
    const chosen = () => page.locator('#window-options [data-pop][aria-pressed=true]').allInnerTexts()
    assert.deepEqual(await pop.allInnerTexts(), ['首领战后弹出', '仅未击杀时弹出', '不弹出'])
    assert.deepEqual(await chosen(), ['不弹出'])
    for (const [n, name] of [[1, '仅未击杀时弹出'], [0, '首领战后弹出']]) {
      await pop.nth(n).click()
      await at('#window-options [aria-pressed=true]:text-is("' + name + '")').waitFor()
      assert.deepEqual(await chosen(), [name])
    }
    assert.deepEqual(await calls('desktopSettings'), [['desktopSettings', { pop: 'wipe' }], ['desktopSettings', { pop: 'all' }]])
    await close()
    console.log('PASS settings: one name, a strip that shows the place, quick-review switches first')
  }

  // Where the window can be seen is said with the switch that decides it.
  for (const mac of [true, false]) {
    const { at, settings, close } = await open({ mac })
    await settings()
    const note = (name) => at('label:has([data-option=' + name + ']), .pop-choice:has([data-pop=' + name + '])').innerText()
    assert.equal((await note('pinned')).includes('所有桌面'), mac)
    assert.equal((await note('all')).includes('所有桌面'), false)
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
    // Every switch stands at the end of its own row.
    const ends = await page.locator('.module-list label').evaluateAll((all) =>
      all.map((el) => el.getBoundingClientRect().right - el.querySelector('input').getBoundingClientRect().right))
    assert.ok(ends.length === 5 && ends.every((gap) => gap >= 0 && gap < 24), ends.join())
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

  // The game was started twice this evening. The first log is fetched without a click, and only
  // the page of the evening says so, because its figures are still those of a part.
  for (const [lang, light] of [['zh-CN', false], ['en', true]]) {
    const logs = [second, first].map((file) => ({ file, size: 4096, changed: 1 }))
    const { page, at, set, calls, shot, english, close } = await open({ lang, light, logs, info: { state: 'off', file: '' } })
    const read = (info, n) => page.evaluate(([info, data]) => window.desk.log(info, data),
      [{ ...ready, file: first, ...info }, n && pull(first, n, false)])
    const [note, message] = [page.locator('.night-rest'), page.locator('.message, .import-report')]
    const row = (state) => at(`[data-log="${first}"][data-state=${state}]`).waitFor()
    await set({ info: { ...ready, file: second, state: 'reading', read: 1024 } })
    await set({ info: { ...ready, file: second, evening: logs.toReversed() }, compressed: pull(second, 2, false) })
    await row('reading')
    // The same evening is not asked for again with every message of the program.
    await set({ info: { lines: 2050 } })
    assert.deepEqual(await calls('readLog'), [['readLog', first]])
    await read({ state: 'reading', read: 1860 })
    await at(`[data-log="${first}"]:has-text("45%")`).waitFor()
    assert.equal(await note.count(), 0)
    await at('.home-current:has-text("模拟首领")').waitFor()
    await at('nav [data-page=night]').click()
    const said = lang === 'en' ? 'Reading the other logs of this evening · 45%' : '正在读取这一晚的其他日志 · 45%'
    assert.equal(await note.innerText(), said)
    const pulls = async (n) => {
      const told = async () => parseInt(await at('.nt-head dl > :nth-child(2) dd').innerText())
      // The fights of a log come in a moment after its state.
      for (let i = 0; i < 40 && (await told()) !== n; i++) await page.waitForTimeout(50)
      assert.equal(await told(), n)
    }
    await pulls(1)
    await shot('evening-reading-' + lang)
    await read({ state: 'ready' }, 1)
    await note.waitFor({ state: 'detached' })
    await pulls(2)
    await shot('evening-whole-' + lang)
    // It came by itself, so nothing announces it and the page stays where it was.
    assert.equal(await message.count(), 0)
    assert.equal(await at('.app').getAttribute('data-view'), 'night')
    await at('.brand-home').click()
    await row('read')
    await at('.live-source:has-text("010226_000056")').waitFor()

    // A log of the evening that cannot be read keeps quiet, until somebody clicks on it. Only the
    // page whose figures lack it says so.
    const older = { file: third, size: 4096, changed: 1 }
    await set({ info: { evening: [...logs, older] } })
    assert.deepEqual((await calls('readLog')).slice(1), [['readLog', third]])
    await at('nav [data-page=night]').click()
    await at('.night-rest:not(.night-lost)').waitFor()
    const lost = lang === 'en'
      ? 'The log from 01/05 00:00 cannot be read, so these numbers are incomplete'
      : '01/05 00:00 的日志读不了，数字不全'
    // Another program has it open. The next try gets one more pull out of it, and nothing opens.
    await read({ file: third, state: 'blocked' })
    const again = at('.night-lost button')
    await again.waitFor()
    assert.equal(await note.count(), 1)
    assert.equal(await note.innerText(), lost + '\n' + (lang === 'en' ? 'Read again' : '再读一次'))
    await pulls(2)
    await shot('evening-lost-' + lang)
    if (lang === 'en') await english('.night-lost')
    await again.click()
    await at('.night-rest:not(.night-lost)').waitFor()
    assert.deepEqual((await calls('readLog')).slice(2), [['readLog', third]])
    await read({ file: third, state: 'blocked' })
    await again.waitFor()
    // Somebody has moved it away meanwhile, so the program does not even try. It is still missing.
    await page.evaluate(() => (window.desk.refuses.readLog = '这份日志已不在列表里 / This log is no longer on the list.'))
    await again.click()
    await page.waitForTimeout(60)
    assert.equal(await note.innerText(), lost + '\n' + (lang === 'en' ? 'Read again' : '再读一次'))
    await page.evaluate(() => delete window.desk.refuses.readLog)
    await again.click()
    await at('.night-rest:not(.night-lost)').waitFor()
    await read({ file: third, state: 'headless' })
    // Its beginning is missing. No further try helps.
    await at('.night-lost').waitFor()
    assert.equal(await note.innerText(), lost)
    assert.equal(await message.count(), 0)
    await at('.brand-home').click()
    // A click while it is being read makes it one that was asked for.
    await page.evaluate((file) => window.desk.logs.push(file), older)
    await page.evaluate(() => window.dispatchEvent(new Event('focus')))
    await at(`[data-log="${third}"][data-state=failed]`).click()
    await read({ file: third, state: 'headless' })
    await message.waitFor()
    await close()
  }
  console.log('PASS the other logs of an evening come by themselves, once and without a word')

  // The end of a pull can be late. The window says why, and goes on at once.
  for (const lang of ['zh-CN', 'en']) {
    const { at, set, shot, english, close } = await open({ lang, info: { state: 'active' } })
    const state = at('.live-state')
    assert.equal(await state.innerText(), lang === 'en' ? 'Recording' : '战斗记录中')
    await set({ info: { state: 'held' } })
    const text = lang === 'en' ? 'Waiting for the rest of this fight' : '游戏还没写完这一场'
    await at('.live-state span:text-is("' + text + '")').waitFor()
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

  // A notebook is low. While there is nothing to decide, the line stands in the tool bar, and a
  // page begins as high as it does without the desktop program.
  for (const [lang, light] of [['zh-CN', true], ['en', false]]) {
    const { page, at, set, calls, shot, english, close } = await open({
      lang, light, width: 1040, height: 720, options: { follow: false },
    })
    const tucked = page.locator('.workspace-header .live-bar')
    const row = page.locator('.app > .live-bar')
    const top = () => at('main').evaluate((el) => el.getBoundingClientRect().top)
    await tucked.waitFor()
    assert.equal(await row.count(), 0)
    const above = await at('.workspace-tools').evaluate((el) => el.getBoundingClientRect().bottom)
    assert.ok((await top()) - above <= 1, 'Something stands between the tool bar and the page')
    // The longest words at once: nothing lies over its neighbour or outside the window.
    await set({ compressed: pull(first, 1) })
    await at('.home-resume').click()
    await set({ info: { state: 'held' }, compressed: pull(first, 2) })
    await at('.latest-pull').waitFor()
    await shot('bar-small-' + lang)
    const boxes = await page
      .locator('.workspace-tools > :not(.live-bar, .grow, [hidden]), .workspace-tools .live-bar button')
      .evaluateAll((all) => all.map((el) => el.getBoundingClientRect()).filter((r) => r.width)
        .map((r) => [Math.round(r.left), Math.round(r.right)]).sort((a, b) => a[0] - b[0]))
    for (const [i, [left, right]] of boxes.entries()) {
      assert.ok(!i || left >= boxes[i - 1][1], lang + ' ' + JSON.stringify(boxes))
      assert.ok(right <= 1040, lang + ' ' + JSON.stringify(boxes))
    }
    // Which boss it was stays readable, whatever else has to give way.
    assert.ok(await at('.latest-pull span').evaluate((el) => el.scrollWidth <= el.clientWidth + 1))
    if (lang === 'en') for (const part of ['.live-state', '.open-brief']) await english('.live-bar ' + part)
    await at('.open-brief').click()
    assert.equal((await calls('quick')).length, 1)
    // It leads to the settings as before, and so does the entry of the side bar.
    await at('.live-state').click()
    await at('.desktop-body').waitFor()
    await page.keyboard.press('Escape')
    await at('.desktop-body').waitFor({ state: 'detached' })
    // Whatever needs the player has a row of its own again.
    for (const patch of [
      { info: { state: 'ready', advanced: false } }, { info: { advanced: true, other: second } },
      { info: { other: undefined }, options: { enabled: false } }, { options: { enabled: true, briefOK: false } },
    ]) {
      await set(patch)
      await row.waitFor()
      assert.equal(await tucked.count(), 0)
    }
    await set({ options: { briefOK: true } })
    await tucked.waitFor()
    await page.setViewportSize({ width: 1040, height: 860 })
    await row.waitFor()
    assert.equal(await at('.desktop-config').innerText(), lang === 'en' ? 'Settings' : '设置')
    await close()
  }
  console.log('PASS low window: the line of the desktop program stands in the tool bar until it is needed')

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
    // A download that stopped shows how far it is and offers to go on, not to start again.
    const said = (cn, us) => (lang === 'en' ? us : cn)
    const part = { ...update, received: 132000000 }
    await set({ update: { ...part, phase: 'downloading', waiting: true } })
    await at('#update-options [role=status]:has-text("' + said('正在重连', 'Reconnecting') + '")').waitFor()
    await at('[data-update=cancel]:has-text("' + said('暂停', 'Pause') + '")').click()
    for (const [phase, error] of [['available'], ['error', 'network'], ['available', 'network']]) {
      await set({ update: { ...part, phase, error } })
      await at('[data-update=download]:has-text("' + said('继续下载', 'Continue') + '")').waitFor()
      assert.equal(await at('.update-progress progress').getAttribute('value'), '132000000')
      assert.equal(await page.locator('.update-progress').count(), 1)
      assert.equal(await at('.live-bar .desktop-update').innerText(), said('更新未完成', 'Update incomplete'))
      // The way round GitHub takes two files. Without the list nothing says what is in the other.
      const round = page.locator('#update-options p:has-text("NGA")')
      const files = /安装包和 ForeverLens-windows-x64\.json，放在同一个文件夹里，再点「选择已下载的安装包」。$/
      assert.equal(await round.count(), lang !== 'en' && phase === 'error' ? 1 : 0)
      if (await round.count()) assert.match(await round.innerText(), files)
      assert.equal(await at('#update-options').evaluate((el) => el.scrollWidth <= el.clientWidth + 1), true)
      await shot('desktop-paused-' + (error ? phase + '-' : '') + lang)
    }
    await at('[data-update=download]').click()
    // A file from elsewhere is picked in the program. The page never names one.
    await at('[data-update=choose]').click()
    assert.deepEqual((await calls('updateAction')).slice(1),
      [['updateAction', 'cancel'], ['updateAction', 'download'], ['updateAction', 'choose']])
    for (const error of ['mismatch', 'unlisted', 'old']) {
      await set({ update: { mode: 'manual', current: '1.5.1', phase: 'error', error } })
      await at('#update-options .warn-status').waitFor()
      assert.equal(await page.locator('[data-update=download], [data-update=install]').count(), 0)
      assert.equal(await at('#update-options').evaluate((el) => el.scrollWidth <= el.clientWidth + 1), true)
      if (lang === 'en') await english('#update-options')
      await shot('desktop-chosen-' + error + '-' + lang)
    }
    await close()
  }
  console.log('PASS the bar holds every offer at once at the smallest size, a stopped download goes on')

  // Guide data have their own date, their own update and their own way in from a file.
  const madeOn = JSON.parse(await readFile(new URL('../src/content.json', import.meta.url), 'utf8')).date
  for (const [lang, light] of [['zh-CN', false], ['zh-CN', true], ['en', false], ['en', true]]) {
    const said = (cn, us) => (lang === 'en' ? us : cn)
    const mode = { mode: 'manual' }
    const used = { number: 1, date: '2026-12-31', ...mode }
    const next = { number: 2, date: '2027-01-08', size: 1540000 }
    const program = { ...mode, current: '1.5.1' }
    const { page, at, set, calls, settings, shot, english, close } = await open({
      lang, light, update: { ...program, phase: 'idle' }, content: { ...used, phase: 'idle' },
    })
    const look = async (name) => {
      assert.equal(await at('#guide-data').evaluate((el) => el.scrollWidth <= el.clientWidth + 1), true)
      if (lang === 'en') await english('#guide-data')
      await shot('guide-data-' + name + '-' + lang + (light ? '-light' : ''))
    }
    const buttons = () => page.locator('#guide-data button').evaluateAll((all) => all.map((b) => b.dataset.guides))
    const status = (text) => at('#guide-data [role=status]:has-text("' + text + '")').waitFor()
    assert.ok((await at('footer').innerText()).includes(said('攻略数据 ', 'Guide data ') + madeOn))
    assert.equal(await page.locator('[data-guide-data]').count(), 0)
    await settings()
    await at('.ctrl-jumps [aria-controls=about-options]').click()
    // The program's button looks for both, so there is no second one.
    assert.deepEqual(await buttons(), ['choose'])
    assert.ok((await at('#guide-data .ctrl-heading').innerText()).endsWith(madeOn))
    await look('idle')
    await at('.dialogHead button').click()
    // Newer data are offered in the bar, unless the program itself has something to say there.
    await set({ content: { ...used, phase: 'available', next } })
    await at('[data-guide-data]').waitFor()
    await shot('guide-data-bar-' + lang + (light ? '-light' : ''))
    await set({ update: { ...program, phase: 'available', version: '1.6.0', size: 1e8 } })
    await at('[data-guide-data]').waitFor({ state: 'detached' })
    assert.equal(await page.locator('.desktop-update').count(), 1)
    await set({ update: { ...program, phase: 'current' } })
    await at('[data-guide-data]').click()
    await at('#about-options:focus').waitFor()
    await status('2027-01-08 · 1.5 MB')
    assert.deepEqual(await buttons(), ['download', 'choose'])
    await look('available')
    await at('[data-guides=download]').click()
    await set({ content: { ...used, phase: 'downloading', next, received: 700000 } })
    await at('#guide-data .update-progress:has-text("45%")').waitFor()
    await look('downloading')
    await at('[data-guides=cancel]').click()
    await set({ content: { ...used, phase: 'available', next, received: 700000 } })
    await at('[data-guides=download]:has-text("' + said('继续下载', 'Continue') + '")').waitFor()
    await set({ content: { ...used, phase: 'ready', ready: { number: 2, date: next.date } } })
    await status(said('下次打开桌面端时启用', 'used from the next start'))
    assert.deepEqual(await buttons(), ['apply', 'choose'])
    await look('ready')
    // Nothing that is not saved is lost to it.
    await page.evaluate(() => (window.desk.blocked = 'unsaved'))
    await at('[data-guides=apply]').click()
    await status(said('请先保存', 'Save your logs'))
    await look('unsaved')
    await page.evaluate(() => (window.desk.blocked = undefined))
    await at('[data-guides=choose]').click()
    assert.deepEqual((await calls('contentAction')).map(([, action]) => action), ['download', 'cancel', 'apply', 'choose'])
    for (const [error, more] of [
      ['network'], ['network', { next, received: 700000 }], ['unavailable'], ['integrity'], ['content'], ['old'], ['disk'],
      ['program', { needs: '1.9.0' }],
    ]) {
      await set({ content: { ...used, phase: 'error', error, ...more } })
      await at('#guide-data .warn-status').waitFor()
      if (more?.needs) await status('v1.9.0')
      await look('error-' + error + (more?.received ? '-kept' : ''))
    }
    await set({ content: { ...used, phase: 'current' } })
    await status(said('没有更新的数据', 'no newer data'))
    // Data that came later than the program can be given back.
    await set({ content: { ...used, number: 2, date: next.date, newer: true, phase: 'idle' } })
    assert.deepEqual(await buttons(), ['choose', 'own'])
    await look('newer')
    await page.evaluate(() => (window.desk.blocked = 'busy'))
    await at('[data-guides=own]').click()
    await status(said('正在读取日志，结束后再试', 'A log is being read'))
    await page.evaluate(() => (window.desk.blocked = undefined))
    await at('[data-guides=own]').click()
    await at('#guide-data .warn-status').waitFor({ state: 'detached' })
    assert.deepEqual((await calls('contentAction')).slice(4).map(([, action]) => action), ['own', 'own'])
    await close()
    // In a low window the offer stands in the tool bar, in a narrow one without its words.
    for (const width of [1366, 1200]) {
      const low = await open({ lang, light, width, height: 690, content: { ...used, phase: 'available', next } })
      const offer = low.at('.live-bar.is-small [data-guide-data]')
      await offer.waitFor()
      assert.equal(await offer.locator('span').isVisible(), width > 1240)
      assert.equal(await offer.getAttribute('aria-label'), said('有新攻略数据', 'New guide data'))
      assert.equal(await low.page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true)
      await low.shot('guide-data-low-' + width + '-' + lang + (light ? '-light' : ''))
      await low.close()
    }
  }
  // On a Mac the program itself is not updated here. The guide data are.
  for (const lang of ['zh-CN', 'en']) {
    const { page, at, set, calls, settings, shot, english, close } = await open({
      lang, mac: true, content: { number: 1, date: '2026-12-31', mode: 'manual', phase: 'idle' },
    })
    await settings()
    await at('.ctrl-jumps [aria-controls=about-options]').click()
    await at('[data-guides=check]').click()
    await at('#guide-data-mode').selectOption('notify')
    assert.deepEqual((await calls('contentAction')).map(([, action]) => action), ['check', 'notify'])
    await shot('guide-data-mac-' + lang)
    if (lang === 'en') await english('#guide-data')
    // The addon in the game has data of its own. They follow only when the player says so.
    const data = { number: 1, date: '2026-12-31' }, expectedData = { number: 2, date: '2027-01-08' }
    const versions = { version: '1.5.1', expectedVersion: '1.5.1' }
    await set({ options: { addon: { state: 'older', ...versions, data, expectedData } } })
    await at('.ctrl-jumps [aria-controls=addon-options]').click()
    await at('.addon-controls p:has-text("2027-01-08")').waitFor()
    await shot('guide-data-addon-' + lang)
    await at('.addon-install').click()
    await at('.addon-controls p:has-text("Interface")').waitFor()
    await shot('guide-data-addon-asked-' + lang)
    assert.deepEqual(await calls('addonAction'), [])
    await at('.addon-install').click()
    assert.deepEqual(await calls('addonAction'), [['addonAction', 'update']])
    await set({ options: { addon: { state: 'current', version: '1.5.1', updated: 'data' } } })
    await at('.addon-controls p:has-text("/reload")').waitFor()
    await shot('guide-data-addon-done-' + lang)
    await set({ options: { addon: { state: 'newer', ...versions, data: expectedData, expectedData: data } } })
    await at('.addon-controls p:has-text("2027-01-08")').waitFor()
    // They can be used as they are. Going back to those of the desktop app is a quiet offer.
    assert.equal(await page.locator('.addon-install').count(), 0)
    await shot('guide-data-addon-newer-' + lang)
    const said = (cn, us) => (lang === 'en' ? us : cn)
    const press = (text) => at('.addon-actions button:text-is("' + text + '")').click()
    await press(said('换成桌面端的数据', "Use the desktop app's data"))
    await at('.addon-controls p:has-text("Interface")').waitFor()
    await shot('guide-data-addon-back-' + lang)
    assert.equal((await calls('addonAction')).length, 1)
    await press(said('开始更换', 'Replace now'))
    assert.deepEqual((await calls('addonAction')).slice(1), [['addonAction', 'update']])
    if (lang === 'en') await english('.desktop-body')
    await close()
  }
  // The page starts with the newer tables, or tells the program that it cannot.
  {
    const table = async (name) => JSON.parse(await readFile(new URL('../' + name, import.meta.url), 'utf8'))
    const raids = await table('src/guides/raids.json')
    raids[3491].tank = ['换成新数据里的坦克打法。', 'The new tank advice.']
    const tables = {
      'src/content.json': JSON.stringify({ ...(await table('src/content.json')), number: 2, date: '2027-01-08' }),
      'src/guides/raids.json': JSON.stringify(raids),
    }
    const { page, at, calls, shot, close } = await open({ tables })
    assert.ok((await at('footer').innerText()).includes('攻略数据 2027-01-08'))
    await at('header nav [data-page=journal]').click()
    await at('.journal-search input').fill('寒嚎')
    await at('.journal :text("换成新数据里的坦克打法。")').waitFor()
    await shot('guide-data-in-use')
    assert.deepEqual(await calls('contentFailed'), [])
    await close()
    const before = problems.length
    const broken = await open({ tables: { ...tables, 'src/guides/raids.json': '[' }, starts: false })
    await broken.page.waitForFunction(() => window.desk.calls.some(([name]) => name === 'contentFailed'))
    await broken.close()
    // That page has an error of its own, on purpose.
    assert.equal(problems.splice(before).length, 1)
    // It is loaded again without them, and says so once.
    for (const [lang, crash, text] of [
      ['zh-CN', { data: 'waiting' }, '页面出错，已重新打开。攻略数据暂时改用自带的。'],
      ['zh-CN', { count: 1, data: 'refused' }, '页面崩溃，已重新打开。攻略数据已改回自带的。'],
      ['zh-TW', { data: 'waiting' }, '頁面出錯，已重新開啟。攻略資料暫時改用內建的。'],
      ['en', { data: 'refused' }, 'The page failed and was opened again. It is back to the built-in guide data.'],
    ]) {
      const { at, shot, close } = await open({ lang, crash })
      await at('.message:text-is("' + text + '")').waitFor()
      await shot('guide-data-' + crash.data + '-' + lang)
      await close()
    }
  }
  // They may name a boss, an instance, an item, a spell and pictures that this version has never heard of.
  {
    const names = ['guides/raids', 'guides/trash', 'guides/hotfixes', 'gear/items', 'gear/best', 'gear/loot', 'gear/odds', 'gear/talents']
      .map((name) => 'src/' + name + '.json')
    const tables = await Promise.all(names.map(async (name) =>
      JSON.parse(await readFile(new URL('../' + name, import.meta.url), 'utf8'))))
    const [raids, trash, hotfixes, items, best, loot, odds, talents] = tables
    const icon = 'inv_future_1'
    raids[3491].mechanics.unshift({
      name: ['未来技能', 'Future spell'], ids: [9999991], tags: ['move'], who: 'all', what: ['会来的。', 'It comes.'], how: ['躲开。', 'Dodge.'],
    })
    raids[99999] = raids[3491]
    trash[9999] = trash[3052]
    hotfixes.push({ encounter: 99999, before: '2027-01-01', text: ['甲', 'A'] })
    items.icons.push(icon)
    items.items.push([999001, '未来头冠', 'Future crown', 4, 1, items.icons.length - 1, 410])
    best.sets.find((set) => set.id === 'mage/fire').items[0] = 999001
    loot.items.push([999001, '未来头冠', 'Future crown', null, 4, 83, 1, 999, icon, 4, 1])
    loot.bosses[3491].unshift(999001)
    loot.bosses[99999] = [999001]
    loot.zones[9999] = [{ kind: 'trash', items: [999001] }]
    odds.bosses[99999] = { gear: 10 }
    talents[1482].nodes[0][8] = icon
    const { page, at, calls, shot, close } = await open({
      tables: Object.fromEntries(tables.map((table, i) => [names[i], JSON.stringify(table)])),
    })
    const visit = (name) => at('header nav [data-page=' + name + ']').click()
    await visit('journal')
    await at('.journal-search input').fill('寒嚎')
    await at('.journal :text("未来技能")').waitFor()
    await at('[role=tab][data-view=loot]').click()
    await at('.loot-list :text("未来头冠")').waitFor()
    await visit('best')
    await at('.best-page [data-class="1482"]').click()
    await at('[data-profile="mage/fire"]').click()
    await at('.best-page :text("未来头冠")').waitFor()
    // Its outfit has no figure in this version. The drawing of the class stands in for it.
    await at('.fit-model[data-status=failed] img.best-figure').waitFor()
    await shot('guide-data-unknown')
    await visit('talents')
    await at('.plan-grid').waitFor()
    await page.waitForTimeout(200)
    assert.deepEqual(await calls('contentFailed'), [])
    await close()
  }
  console.log('PASS guide data: offered, loaded, refused and used by the page before its own')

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

  // Errors of the page go to the local record. What a problem report needs is one click away, with
  // the last of them.
  for (const lang of ['zh-CN', 'en', 'zh-TW']) {
    const { page, at, set, calls, settings, shot, english, close } = await open({ lang, light: lang !== 'zh-CN' })
    const en = lang === 'en'
    const said = { 'zh-CN': 0, en: 1, 'zh-TW': 2 }[lang]
    const button = (...names) => at('.diagnostics button:text-is("' + names[said] + '")')
    const copy = button('复制诊断信息', 'Copy diagnostics', '複製診斷資訊')
    await settings()
    await at('.ctrl-jumps [aria-controls=about-options]').click()
    await copy.waitFor()
    // Without an error there is no record to open.
    assert.equal(await page.locator('.diagnostics button').count(), en ? 2 : 3)
    await shot('diagnostics-' + lang)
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
    await at('.diagnostics p:has-text("2026-12-27 18:05")').waitFor()
    await shot('error-record-' + lang)
    const record = '2026-12-27 18:05:35 · page\nRangeError'
    await page.evaluate((text) => (window.desk.record = text + '\n\n2026-12-26 12:00:00 · page\nError: Northwind-Frostmoon'), record)
    await at('.diagnostics summary').click()
    await at('.diagnostics pre:has-text("RangeError")').waitFor()
    const preview = await at('.diagnostics pre').textContent()
    assert.doesNotMatch(preview, /Northwind|Frostmoon/)
    await page.evaluate(() => (window.desk.record = '2026-12-27 18:05:36 · page\nSyntaxError'))
    await copy.click()
    await button('已复制', 'Copied', '已複製').waitFor()
    const text = await page.evaluate(() => window.copied)
    assert.match(text, /^\S+ 9\.9\.9 · Windows 11 \(10\.0\.26100\) x64 · 16 GB\n/)
    assert.equal(text, preview)
    assert.ok(text.includes('\n' + record + '\n'))
    await at('.diagnostics summary').click()
    // Neither the folder nor the name of the log goes along.
    assert.doesNotMatch(text, /_forever_|WoWCombatLog|\d{6}_\d{6}/)
    if (en) assert.doesNotMatch(text, /\p{Script=Han}/u)
    await button('打开错误记录', 'Open error record', '開啟錯誤紀錄').click()
    assert.deepEqual(await calls('openFile'), [['openFile', 'errors']])
    await button('反馈问题', 'Report a problem', '回報問題').click()
    if (!en) await at('.diagnostics button:text-is("NGA 回帖")').click()
    assert.deepEqual((await calls('reference')).map((x) => x[1]), ['issues:' + lang, ...(en ? [] : ['nga'])])
    await copy.waitFor()
    await page.evaluate(() => (window.noClipboard = true))
    await copy.click()
    await at('.desktop-body [role=alert]').waitFor()
    if (en) await english('.desktop-body')
    await close()
  }
  console.log('PASS diagnostics: errors nothing catches go on record, copied without folders, two ways to report')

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

  // An evening goes on whose first log is saved, but what is saved of it is damaged. Then it is read
  // from the folder like one that was never saved.
  {
    const lines = raidLog(20)
    const logs = [
      [first, lines],
      [third, lines.replace(/^01\/0(\d)/gm, (_, day) => '01/0' + (+day + 4)).replaceAll('-00000000AA', '-00000000AB')],
    ].map(([name, text]) => ({ name, mimeType: 'text/plain', buffer: Buffer.from(text) }))
    const older = { file: first, size: logs[0].buffer.length, changed: 1 }
    const { page, at, set, calls, close } = await open({ info: { state: 'waiting', file: '' }, logs: [older] })
    await at('input[type=file]').setInputFiles(logs)
    await at('.message:has-text("已读取 2 份日志")').waitFor()
    await at('button[title="另存个人复盘"]').click()
    await at('dialog .credits .gold').click()
    await at('.message:has-text("已保存到本机")').waitFor()
    await page.evaluate((file) => new Promise((resolve, reject) => {
      const op = indexedDB.open('ForeverLens', 1)
      op.onsuccess = () => {
        const tx = op.result.transaction('reports', 'readwrite')
        tx.objectStore('reports').put(new Blob(['damaged']), ['fight', file, 1])
        tx.oncomplete = () => resolve(op.result.close())
        tx.onabort = reject
      }
    }), first)
    await page.reload()
    await at(`[data-log="${first}"][data-state=read]`).waitFor()
    await set({ info: { ...ready, file: second, evening: [older, { ...older, file: second }] } })
    await at(`[data-log="${first}"][data-state=reading]`).waitFor()
    assert.deepEqual(await calls('readLog'), [['readLog', first]])
    await close()
    console.log('PASS archive: a damaged log of the evening is read from the folder')
  }

  // The assistant says how long the model has been at it, and shows what it has written so far.
  for (const [lang, light] of [['zh-CN', false], ['en', true]]) {
    const { page, at, shot, close } = await open({
      lang, light, options: { follow: false }, model: { base: 'https://model.example/v1', model: 'my-model', hasKey: true, stored: true },
    })
    await page.clock.install()
    await page.evaluate((data) => window.desk.set({ compressed: data }), pull(first, 1, false))
    await at('.home-resume').click()
    await at('.lensAi').click()
    await at('.assistant textarea').fill(lang === 'en' ? 'Who fell first?' : '谁先倒下？')
    const send = async () => {
      await at('.approve-send').check()
      await at('.assistant .gold').click()
      await at('.elapsed').waitFor()
    }
    const elapsed = async (text) => {
      await page.clock.runFor(0)
      assert.equal(await at('.elapsed').innerText(), text)
    }
    await send()
    await page.clock.runFor(83000)
    await elapsed(lang === 'en' ? 'Waiting 01:23' : '已等待 01:23')
    assert.equal(await page.locator('.answer').count(), 0)
    await shot('assistant-waiting-' + lang, at('dialog'))
    const [half, whole] = lang === 'en'
      ? ['The tank fell first at 00:17.300. ', 'Both healers were moving at 00:16.200.']
      : ['坦克在 00:17.300 先倒。', '两名治疗在 00:16.200 都在跑位。']
    await page.evaluate((text) => window.desk.write(text), half)
    await page.clock.runFor(540000)
    await elapsed(lang === 'en' ? 'Answering 10:23' : '正在回答 10:23')
    // A click on a time leaves the dialog and would end the answer, so the times are text until then.
    assert.equal((await at('.answer span').innerText()).trim(), half.trim())
    assert.equal(await page.locator('.answer button').count(), 0)
    await shot('assistant-answering-' + lang, at('dialog'))
    await page.evaluate((text) => window.desk.answer(text), half + whole)
    await at('.elapsed').waitFor({ state: 'detached' })
    assert.equal(await page.locator('.answer .stamp').count(), 2)
    // The next one is stopped halfway. What has come of it stays, and nothing is added later.
    await send()
    assert.equal(await page.locator('.answer').count(), 0)
    await page.evaluate((text) => window.desk.write(text), half)
    await at('.assistant .gold').click()
    await at('.assistant [role=alert]').waitFor()
    await page.evaluate((text) => window.desk.write(text), half + whole)
    await page.clock.runFor(300)
    assert.equal((await at('.answer span').innerText()).trim(), half.trim())
    assert.equal(await at('.answer .stamp').innerText(), '00:17.300')
    // Why it ended stands in view, also below a long answer.
    const [text, box] = await Promise.all(['.assistant [role=alert]', '.assistant'].map((s) => at(s).boundingBox()))
    assert.ok(text.y >= box.y && text.y + text.height <= box.y + box.height + 1, JSON.stringify([text, box]))
    await shot('assistant-stopped-' + lang, at('dialog'))
    await close()
  }
  console.log('PASS the assistant shows the time that has passed and the answer as it grows')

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
    // A busy computer takes its time for these 35 MB.
    await page.waitForFunction(() => window.parts.some(([part]) => part > 25), null, { timeout: 60000 })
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
