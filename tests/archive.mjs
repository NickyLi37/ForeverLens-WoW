// The local archive of the desktop app: quitting with unsaved logs, saved logs, rulings on a
// watched log, archives of 1.0.2, damaged ones, and pages that crash. Invented data only.
import electronPath from 'electron'
import { _electron } from 'playwright-core'
import { loneLog, raidLog, volleyLog } from './fixture.ts'
import { exampleBattle } from '../demo.mjs'
import { roster } from '../src/analysis.ts'
import { parseLog } from '../src/parser.ts'
import { packDecisions } from '../src/reviewArchive.ts'
import { canAssign, canRule, notes } from '../src/reviewMetrics.ts'
import { reviewFight } from '../src/reviewRules.ts'
import { gunzipSync, gzipSync } from 'node:zlib'
import {
  appendFile, mkdir, mkdtemp, readFile, rm, stat, utimes, writeFile,
} from 'node:fs/promises'
import { homedir, tmpdir } from 'node:os'
import path from 'node:path'
import assert from 'node:assert/strict'

const temp = await mkdtemp(path.join(tmpdir(), 'ForeverLens-check-'))
const profile = path.join(temp, 'profile')
const problems = []
let app, page
async function start(userData = profile) {
  app = await _electron.launch({
    executablePath: path.resolve(process.argv[2] || electronPath),
    args: [
      ...(process.argv[2] ? [] : [process.cwd()]),
      '--test-hidden',
      '--test-quit',
      ...(process.platform === 'win32' ? ['--force-device-scale-factor=1'] : []),
      '--user-data-dir=' + userData,
    ],
    timeout: 30000,
  })
  // Stands in for the system's dialogs: records them and gives the chosen answer. Without
  // one the question stays open until the program closes it.
  await app.evaluate(({ app, dialog }) => {
    app.asked = []
    dialog.showMessageBox = async (...args) => {
      const { signal, cancelId } = args.at(-1)
      app.asked.push(args.at(-1))
      if (app.answer === undefined)
        await new Promise((resolve) => signal.addEventListener('abort', resolve))
      return { response: app.answer ?? cancelId }
    }
    dialog.showErrorBox = (...text) => app.asked.push(text.join('\n'))
  })
  page = await app.firstWindow()
  page.on('pageerror', (e) => problems.push(String(e)))
  page.setDefaultTimeout(18000)
  await at('.home-page').waitFor()
}
const [save, discard, cancel, none] = [0, 1, 2]
const leave = (answer) =>
  app.evaluate(({ app }, answer) => {
    app.answer = answer
    app.quit()
  }, answer)
async function quit(answer) {
  const ended = app.waitForEvent('close')
  await leave(answer)
  await ended
}
const at = (s) => page.locator(s).first()
const click = async (s) => {
  await at(s).waitFor()
  await at(s).dispatchEvent('click')
}
/** Waits for a state of the host. waitForFunction takes the promise of an async test for a yes. */
async function desktop(test) {
  for (let i = 0; i < 200; i++) {
    if (test(await page.evaluate(() => window.lens.desktop()))) return
    await page.waitForTimeout(100)
  }
  assert.fail('Not reached: ' + test)
}
async function reload() {
  await page.reload()
  await at('.home-page').waitFor()
}
const settings = async () => {
  await click('.desktop-config')
  await at('.saved-logs').waitFor()
}
const update = async (message) => {
  await click('button[title="另存个人复盘"]')
  await click('dialog .credits .gold')
  await at('.message:has-text("' + message + '")').waitFor()
}
/** The logs of the fight list, which stays open. */
const openLogs = async () => {
  await click('button[title="战斗列表"]')
  return (await at('dialog select').locator('option').allInnerTexts()).slice(1)
}
const openSaved = (log) => click(`.saved-logs li:has-text("${log}") button:has-text("打开")`)
const remove = async (log) => {
  await click('.saved-logs li:has-text("' + log + '") button:has-text("移除")')
  await click('.saved-logs button:has-text("确认移除")')
}
/** Lets the next dialog fail while it is drawn. Everything on the page is then drawn again. */
const fail = async () => {
  await page.evaluate(() => {
    const { showModal } = HTMLDialogElement.prototype
    HTMLDialogElement.prototype.showModal = () => {
      HTMLDialogElement.prototype.showModal = showModal
      throw Error('test')
    }
    document.querySelector('.app').dataset.failed = 'true'
  })
  await click('button[title="战斗列表"]')
  await at('.app[data-failed]').waitFor({ state: 'detached' })
}
/** Exports with names. Without a file the user cancels the system's dialog. */
const exportReport = async (file) => {
  await app.evaluate(({ app, session }, file) => {
    app.download = new Promise((resolve) =>
      session.defaultSession.once('will-download', (_e, item) => {
        item.once('done', (_event, state) => resolve(state))
        if (file) item.setSavePath(file)
        else item.cancel()
      }),
    )
  }, file)
  await click('button[title="另存个人复盘"]')
  await at('.option:has-text("保留姓名") input').check()
  await click('button:has-text("保存 HTML")')
  return app.evaluate(({ app }) => app.download)
}
const importLogs = async (...names) => {
  await at('input[type=file]').setInputFiles(
    names.map((name) => ({
      name,
      mimeType: 'text/plain',
      buffer: Buffer.from(name === first ? raidLog(20) : exampleBattle()),
    })),
  )
  await at('.message:has-text("已读取 ' + names.length + ' 份日志")').waitFor()
}
const rows = (count) =>
  page.waitForFunction((n) => document.querySelectorAll('.saved-logs li').length === n, count)
// The content of the archive after changing some values. Fights are passed as base64.
const store = (changes = []) =>
  page.evaluate(async (changes) => {
    const done = (op) =>
      new Promise((resolve, reject) => {
        op.onsuccess = () => resolve(op.result)
        op.onerror = () => reject(op.error)
      })
    const open = indexedDB.open('ForeverLens', 1)
    open.onupgradeneeded = () => open.result.createObjectStore('reports')
    const db = await done(open)
    const tx = db.transaction('reports', 'readwrite')
    // A page that is left before this takes the changes with it.
    const stored = new Promise((resolve, reject) => {
      tx.oncomplete = resolve
      tx.onabort = () => reject(tx.error)
    })
    const reports = tx.objectStore('reports')
    const blob = (data) => new Blob([Uint8Array.from(atob(data), (c) => c.charCodeAt(0))])
    for (const [key, data] of changes)
      if (data === null) reports.delete(key)
      else reports.put(typeof data === 'string' ? blob(data) : data, key)
    const keys = await done(reports.getAllKeys())
    const values = await done(reports.getAll())
    await stored
    db.close()
    return keys.map((key, i) => ({ key, value: values[i] instanceof Blob ? undefined : values[i] }))
  }, changes)
const zip = (value) => gzipSync(JSON.stringify(value)).toString('base64')
// Two evenings: logs of the same one would be read together.
const first = 'WoWCombatLog-010126_235945.txt'
const second = 'WoWCombatLog-010326_235945.txt'
const books = [
  { file: first, ...parseLog(raidLog(20), first) },
  { file: second, ...parseLog(exampleBattle(), second) },
]
// The session, and for each log an entry, how far its pulls got and its fights.
const stored = books.reduce((n, b) => n + 2 + b.fights.length, 1)
const kept = async () => (await store()).filter(({ key }) => key[0] === 'result')

try {
  // Two different evenings with the same basename. Only the most recent one is open
  // after restart, but both must survive a second import in the opposite order.
  const collision = path.join(temp, 'same-name')
  const pair = [loneLog(), volleyLog()].map((text) => ({
    name: '团本.txt', mimeType: 'text/plain', buffer: Buffer.from(text),
  }))
  const readPair = async (files) => {
    await at('input[type=file]').setInputFiles(files)
    await at('.message:has-text("已读取 2 份日志，2 次首领战")').waitFor()
    await click('.message')
    await update('已保存到本机')
    const logs = (await store()).filter(({ key }) => key[0] === 'log')
    assert.deepEqual(logs.map(({ value }) => [value.file, value.started.slice(0, 10)]).sort(), [
      ['团本 (2).txt', '2026-01-18'], ['团本.txt', '2026-01-14'],
    ])
    assert.equal((await kept()).length, 2)
  }
  await start(collision)
  await at('.lang-btn').selectOption('zh-CN')
  await readPair(pair)
  await quit(cancel)
  await start(collision)
  // Startup only unpacks the selected evening. The other one is reachable even
  // without a watched Logs folder, and its archive key survives either order.
  await at('.home-meta:text-is("1 份日志 · 1 次首领战")').waitFor()
  await click('.home-page .more-saved:text-is("另有 1 份存档")')
  await rows(2)
  await openSaved('2026-01-14')
  await at('.app[data-view=summary]:has-text("悲伤之井")').waitFor()
  assert.deepEqual((await openLogs()).sort(), ['团本 (2).txt', '团本.txt'])
  await page.keyboard.press('Escape')
  await reload()
  await readPair(pair.reverse())
  // Removing the logs while keeping their progress must not reserve two
  // additional names the next time they are read.
  await settings()
  await at('.saved-logs input[role=switch]').check()
  await remove('2026-01-14')
  await rows(1)
  await remove('2026-01-18')
  await rows(0)
  assert.equal((await kept()).length, 2)
  await page.keyboard.press('Escape')
  await reload()
  await readPair(pair)
  await quit(cancel)
  console.log('PASS distinct same-name logs keep both archive entries and their progress after restart and reread')

  await mkdir(profile)
  await start()
  await at('.lang-btn').selectOption('zh-CN')
  for (const _ of [1, 2]) {
    await fail()
    await at('.message:text-is("页面出错，已回到主页。")').waitFor()
  }
  await click('button[title="另存个人复盘"]')
  assert.ok(await at('dialog .credits .gold').isDisabled())
  await page.keyboard.press('Escape')
  await importLogs(first, second)
  await fail()
  await at('.stopped p:text-is("没有保存的内容丢了。")').waitFor()
  // The failure is on record with its place, and without the folders it happened in.
  await at('.stopped .diagnostics').waitFor()
  const record = await readFile(path.join(profile, 'errors.txt'), 'utf8')
  assert.match(record, /^[\d-]{10} [\d:]{8} · ForeverLens [\d.]+ · \w+ \w+ · page\nError: …\n    at /)
  for (const folder of [temp, tmpdir(), process.cwd(), homedir()]) assert.ok(!record.includes(folder), record)
  await click('.stopped .gold')
  await at('.home-page:has-text("演示")').waitFor()
  console.log('PASS the demo stays a demo when the page fails, lost logs are told and the failure is on record')

  await importLogs(second, first)
  // Neither of these leaves a copy, so quitting still asks. No folder can take a file's place.
  const report = path.join(temp, 'report.html')
  await writeFile(report, '')
  assert.equal(await exportReport(path.join(report, 'report.html')), 'interrupted')
  await at('.message:has-text("没有导出。文件写不进去")').waitFor()
  await click('.message')
  assert.equal(await exportReport(), 'cancelled')
  assert.equal(await page.locator('.message').count(), 0)
  await leave(cancel)
  await page.waitForTimeout(200)
  assert.deepEqual(await app.evaluate(({ app }) => app.asked.map(({ detail }) => detail)), [
    '还没有保存：2 份导入的日志',
  ])
  await page.evaluate(() => {
    const { blob } = Response.prototype
    Response.prototype.blob = async function () {
      await new Promise((resolve) => setTimeout(resolve, 50))
      return blob.call(this)
    }
  })
  // Asked again while the page saves, the program would stay open.
  const ended = app.waitForEvent('close')
  await leave(save)
  await at('.cover:has-text("正在保存")').waitFor()
  await leave(cancel)
  await ended
  await start()
  // Every reading of the archive from here on, by the first part of its keys.
  await page.addInitScript(() => {
    const { getAll } = IDBObjectStore.prototype
    window.readings = []
    IDBObjectStore.prototype.getAll = function (range) {
      window.readings.push(range?.lower.join())
      return getAll.call(this, range)
    }
  })
  await reload()
  const readings = () => page.evaluate(() => window.readings)
  assert.deepEqual(await readings(), ['log', 'fight,' + second])
  assert.deepEqual(await openLogs(), [second])
  // The arrows of the summary lead to the evening that is only saved, and back.
  await page.keyboard.press('Escape')
  await click('button[title="今日总结"]')
  const evening = async (arrow, date) => {
    await click(`.nt-switch button[title="${arrow}"]:enabled`)
    await at(`.nt-head time:text-is("${date}")`).waitFor()
  }
  await evening('上一次活动', '1 月 1 日 周四')
  assert.deepEqual((await readings()).slice(2), ['fight,' + first])
  assert.ok(await at('.nt-switch button[title="上一次活动"]').isDisabled())
  await evening('下一次活动', '1 月 3 日 周六')
  assert.ok(await at('.nt-switch button[title="下一次活动"]').isDisabled())
  assert.equal((await readings()).length, 3)
  await reload()
  assert.deepEqual(await openLogs(), [second])
  await click('dialog .more-saved:text-is("另有 1 份存档")')
  await openSaved('2026-01-01')
  await at('.app[data-view=summary]:has-text("01/02 00:00")').waitFor()
  assert.deepEqual((await readings()).slice(2), ['fight,' + first])
  assert.deepEqual(await openLogs(), [second, first])
  assert.equal(await page.locator('.more-saved').count(), 0)
  // Nothing is asked now, also after opening the saved logs again. Cancel would keep the
  // program open.
  await reload()
  await importLogs(first, second)
  await quit(cancel)
  console.log('PASS quitting with imported logs asks once and saves them, and one evening opens')

  await start()
  await settings()
  assert.deepEqual(await page.locator('.saved-logs time').allInnerTexts(), [
    '2026-01-03 19:00',
    '2026-01-01 23:59',
  ])
  assert.equal((await store()).length, stored)
  await remove('2026-01-03')
  await rows(1)
  await page.keyboard.press('Escape')
  // A save that fails says why and leaves the archive as it was.
  await page.evaluate(() => {
    const { put } = IDBObjectStore.prototype
    IDBObjectStore.prototype.put = function () {
      IDBObjectStore.prototype.put = put
      throw new DOMException('', 'QuotaExceededError')
    }
  })
  await update('没有保存。磁盘空间不足，清理后再试。')
  // A removed log is closed too, or the next save would bring it back.
  await update('已保存到本机')
  assert.deepEqual((await store()).map(({ key }) => key), [
    'session',
    ['fight', first, 0],
    ['fight', first, 1],
    ['log', first],
    ['result', first],
  ])
  await settings()
  await click('.saved-logs > button')
  const confirm = at('.saved-logs button:has-text("确认清除全部")')
  // The second half of a double click does not answer.
  await confirm.dispatchEvent('click', { detail: 2 })
  assert.equal(await page.locator('.saved-logs li').count(), 1)
  await confirm.dispatchEvent('click')
  await at('.saved-logs p').waitFor()
  assert.deepEqual(await store(), [])
  await page.keyboard.press('Escape')
  await at('.home-page:has-text("演示")').waitFor()
  console.log('PASS saved logs: list, remove one, full disk, remove all')

  // How far each pull got goes with its log, or stays when the player wants it. It has no name.
  await importLogs(first, second)
  await update('已保存到本机')
  const pulls = (file) => kept().then((all) => all.find(({ value }) => value.file === file)?.value.pulls)
  const sonya = (await pulls(second)).filter((x) => x.encounter === 3490)
  assert.ok(sonya.length > 1 && sonya.some((x) => x.result === 'kill'))
  const written = JSON.stringify((await kept()).map(({ value }) => value.pulls))
  for (const { name } of books.flatMap((b) => b.fights).flatMap((f) => f.actors))
    assert.ok(!written.includes(name), name)
  // A log of an older version has none yet. The page of a boss reads it for them.
  await store([[['result', second], null]])
  await reload()
  const boss = async () => {
    await click('nav [data-page=journal]')
    await at('.journal-search input').fill('#3490')
    await click('.journal-boss')
  }
  await boss()
  await page.waitForFunction(async () => {
    const op = indexedDB.open('ForeverLens', 1)
    const db = await new Promise((resolve) => (op.onsuccess = () => resolve(op.result)))
    const all = db.transaction('reports').objectStore('reports').getAllKeys()
    const keys = await new Promise((resolve) => (all.onsuccess = () => resolve(all.result)))
    db.close()
    return keys.filter((key) => key[0] === 'result').length === 2
  })
  assert.deepEqual((await pulls(second)).filter((x) => x.encounter === 3490), sonya)
  await settings()
  await remove('2026-01-01')
  await rows(1)
  assert.deepEqual((await kept()).map(({ key }) => key[1]), [second])
  await at('.saved-logs input[role=switch]').check()
  await remove('2026-01-03')
  const total = (await pulls(second)).length
  await at('.saved-logs p:text-is("没有存档，留有 ' + total + ' 次开怪的首领进度")').waitFor()
  assert.deepEqual((await kept()).map(({ key }) => key[1]), [second])
  await page.keyboard.press('Escape')
  await reload()
  await boss()
  await at('.journal-evenings li:has-text("击杀")').waitFor()
  assert.equal((await at('.journal-evenings li').innerText()).replace(/\s+/g, ' ').trim(),
    '击杀 01-03 ' + sonya.length + ' 次')
  await settings()
  await click('.saved-logs > button')
  await click('.saved-logs button:has-text("确认清除全部")')
  await at('.saved-logs p:text-is("还没有存档")').waitFor()
  assert.deepEqual((await store()).filter(({ key }) => key !== 'session'), [])
  // The choice lasts. What follows runs without it.
  await page.evaluate(() => localStorage.removeItem('foreverlens.keepResults'))
  await page.keyboard.press('Escape')
  await quit(cancel)
  console.log('PASS the progress on a boss: without names, filled in for old logs, gone with its log or kept on wish')

  // An archive of 1.0.2 with a ruling on the log that is still being watched.
  const wipe = books[1].fights.find((f) => f.result === 'wipe' && f.mapId === 3052)
  const { issues } = reviewFight(wipe, roster(wipe, true))
  const mistake = issues.findIndex((i) => canRule(i) && !canAssign(i) && i.focus)
  notes.set(wipe, { [mistake]: { verdict: 'confirmed' } })
  const review = packDecisions(books)
  assert.equal(review[0].rows.length, 1)
  const logs = path.join(temp, '_forever_', 'Logs')
  await mkdir(logs, { recursive: true })
  await writeFile(path.join(logs, second), exampleBattle())
  await writeFile(
    path.join(profile, 'desktop-v5.json'),
    JSON.stringify({ enabled: true, directory: logs }),
  )
  // The other log went on after the archive was saved.
  const after = new Date(2026, 0, 5)
  await writeFile(path.join(logs, first), raidLog(20))
  await utimes(path.join(logs, first), after, after)
  await start()
  await store([['latest', zip({ schema: 1, books, fight: wipe.id, date: '2026/1/4 23:10:05', review })]])
  await reload()
  await at('.live-state:has-text("实时监控中")').waitFor()
  await at(`[data-log="${first}"][data-state=new]:has-text("2 次首领战")`).waitFor()
  await rm(path.join(logs, first))
  // A report says neither when the archive was saved nor how long the log is.
  assert.equal(await exportReport(report), 'completed')
  const [, seed] = /<script id="seed"[^>]*>([^<]+)/.exec(await readFile(report, 'utf8'))
  assert.doesNotMatch(gunzipSync(Buffer.from(seed, 'base64')).toString(), /"(read|saved|recorder)":/)
  await update('已保存到本机')
  const archive = await store()
  assert.equal(archive.length, stored)
  const ruled = ({ key, value }) => String(key) === 'log,' + second && value.review
  assert.deepEqual(archive.map(ruled).find(Boolean), [{ ...review[0], book: 0 }])
  // The first one sets the clock and speaks for shared pulls, so an opened log takes its place.
  await settings()
  await openSaved('2026-01-01')
  await at('.app[data-view=summary]').waitFor()
  assert.deepEqual(await openLogs(), [first, second])
  // The watcher also brings a log that was left closed, because another evening was looked at
  // last. Its ruling is still there after that.
  await store([['session', { date: '', fight: books[0].fights[0].id }]])
  await reload()
  await at('.home-resume:has-text("模拟首领")').waitFor()
  await at('.live-state:has-text("实时监控中")').waitFor()
  assert.deepEqual(await openLogs(), [first, second])
  await page.keyboard.press('Escape')
  await update('已保存到本机')
  assert.deepEqual((await store()).map(ruled).find(Boolean), [{ ...review[0], book: 0 }])
  await click('button[title="战斗列表"]')
  await click(`.fightRow:has-text("${wipe.started.slice(11, 19)}")`)
  await click('.brand-home')
  await update('已保存到本机')
  console.log('PASS archive of 1.0.2, and a ruling survives reading the watched log again')

  await click('.home-resume')
  await click('nav button:has-text("机制复盘")')
  await page.locator('.co-nav button').nth(1).dispatchEvent('click')
  await click('.co-event-main')
  await click('.co-ruling button:has-text("确认失误")')
  await fail()
  await at('.message:text-is("页面出错，已回到主页。")').waitFor()
  await fail()
  // If the watched log has been read again by now, its ruling is still open and nothing is lost.
  await at('.message:has-text("页面出错，这次没有载入存档。")').waitFor()

  // The next version may write what this one cannot read, or change the database itself.
  const key = ['log', first]
  const entry = archive.find((x) => String(x.key) === String(key)).value
  const later = { ...entry, app: '999.0.0', head: { ...entry.head, version: 23 }, started: undefined }
  await store([[key, later]])
  await reload()
  await at('.message:text-is("1 份存档来自较新的版本，请更新无限战纪。")').waitFor()
  await settings()
  await at('.saved-logs li:has-text("需更新到 999.0.0")').waitFor()
  await store([[key, entry]])

  // Damage shows when the log is opened, by hand or as the last evening. The others still open.
  await store([[['fight', first, 1], zip(books[0].fights[1]).slice(0, 400)]])
  await reload()
  // The arrow to that evening finds nothing and says why.
  await click('nav [data-page=night]')
  await click('.nt-switch button')
  await at('.message:has-text("1 份存档读不出来")').waitFor()
  await reload()
  await settings()
  await rows(2)
  assert.equal(await page.locator('.message').count(), 0)
  await openSaved('2026-01-01')
  await at('.saved-logs li:has-text("读不出来")').waitFor()
  await store([['session', { date: '', fight: books[0].fights[0].id }]])
  await reload()
  await at('.message:has-text("1 份存档读不出来")').waitFor()
  await at('.home-resume').waitFor()
  await settings()
  await rows(2)
  await remove('读不出来')
  await rows(1)
  await at('.message').waitFor({ state: 'detached' })
  await store([['latest', zip({ schema: 1, books }).slice(0, 400)]])
  await reload()
  await at('.message:has-text("1 份存档读不出来")').waitFor()
  await at('.home-resume').waitFor()
  await settings()
  await remove('旧版存档')
  await rows(1)
  await page.keyboard.press('Escape')
  await importLogs('third.txt')
  await quit(discard)
  await start()
  await importLogs('third.txt')
  assert.equal(await exportReport(report), 'completed')
  await at('.message:text-is("已导出。")').waitFor()
  // The watched log comes back by itself, so opening it by hand changes nothing.
  await at('.live-state:has-text("实时监控中")').waitFor()
  await importLogs(second)
  await quit(cancel)
  await start()
  assert.equal((await store()).length, 1 + 1 + books[1].fights.length + (await kept()).length)
  // What was read keeps its progress, also when the log itself was not saved.
  assert.deepEqual((await kept()).map(({ key }) => key[1]), [second, 'third.txt'])
  assert.deepEqual(problems, [])
  console.log('PASS a log that cannot be read leaves the others alone, unsaved logs can go')

  // Damage that only shows once the fight is opened.
  const damaged = structuredClone(books[0])
  damaged.fights[0].events.push(null)
  const { id: fight } = damaged.fights[1]
  await store([['latest', zip({ schema: 1, books: [damaged], fight, date: '' })]])
  await reload()
  const openDamaged = async (message) => {
    await click('button[title="战斗列表"]')
    await click('.fightRow:has-text("' + damaged.fights[0].started.slice(11, 19) + '")')
    await at('.message:has-text("' + message + '")').waitFor()
    await at('.home-page').waitFor()
  }
  await openDamaged('页面出错，已回到主页。')
  await openDamaged('页面出错，这次没有载入存档。')
  await at('.live-state:has-text("实时监控中")').waitFor()
  // A held Enter asks, but does not answer.
  await at('.left-out button:has-text("清除存档")').focus()
  for (const press of ['down', 'down', 'up']) await page.keyboard[press]('Enter')
  await click('.left-out button:has-text("确认清除")')
  await at('.message:has-text("存档已清除。")').waitFor()
  assert.deepEqual(await store(), [])
  // The watched log is read again.
  await at('.home-page:not(:has-text("演示")) .home-resume').waitFor()
  // The watched log is removed just when its scan starts again. The scan is faster than the
  // demo, which must not take the place of the fights that have arrived.
  await update('已保存到本机')
  await settings()
  await page.evaluate(async () => {
    const wait = (time) => new Promise((resolve) => setTimeout(resolve, time))
    const { text } = Response.prototype
    Response.prototype.text = async function () {
      Response.prototype.text = text
      await wait(1500)
      return text.call(this)
    }
    const watching = () => document.querySelector('.live-state').innerText.includes('实时监控中')
    const clear = [...document.querySelectorAll('.saved-logs > button')].at(-1)
    clear.click()
    await wait(100)
    await window.lens.rescan()
    while (watching()) await wait(1)
    clear.click()
    await wait(2500)
  })
  await at('.saved-logs p:text-is("还没有存档")').waitFor()
  await page.keyboard.press('Escape')
  await at('.live-state:has-text("实时监控中")').waitFor()
  await at('.home-page:has-text("1 份日志 · ' + books[1].fights.length + ' 次首领战")').waitFor()
  console.log('PASS a page that fails goes home, then on without the archive')

  // An earlier log is saved after its first pull. More of it is written while nothing follows it.
  const text = raidLog(20)
  const cut = text.indexOf('\r\n', text.indexOf('ENCOUNTER_END')) + 2
  const past = new Date(2026, 0, 3)
  await writeFile(path.join(logs, first), text.slice(0, cut))
  await utimes(path.join(logs, first), past, past)
  await reload()
  const row = (state, pulls = '') =>
    at(`[data-log="${first}"][data-state=${state}]:has-text("${pulls}")`).waitFor()
  await row('new')
  await click(`[data-log="${first}"]`)
  await row('read', '1 次首领战')
  await update('已保存到本机')
  await appendFile(path.join(logs, first), text.slice(cut))
  await utimes(path.join(logs, first), past, past)
  await reload()
  await row('new', '1 次首领战')
  await click(`[data-log="${first}"]`)
  await row('read', '2 次首领战')
  await update('已保存到本机')
  // Removing it closes it too, so it can be read once more.
  await settings()
  await remove('2026-01-01')
  await page.keyboard.press('Escape')
  await row('new')
  // A copy from halfway, opened by hand, leaves the rest to read, whatever was read before.
  const byHand = async (content) => {
    await at('input[type=file]').setInputFiles({
      name: first,
      mimeType: 'text/plain',
      buffer: Buffer.from(content),
    })
    await at('.message:has-text("已读取 1 份日志")').waitFor()
    await click('.brand-home')
  }
  for (const _ of [1, 2]) {
    await byHand(text.slice(0, cut))
    await row('new', '1 次首领战')
    await click(`[data-log="${first}"]`)
    await row('read', '2 次首领战')
  }
  await update('已保存到本机')
  // The whole log leaves nothing, also when only its last lines are new.
  const longer = text + '\r\n01/03/2026 20:00:00.0008  ZONE_CHANGE,0,"",0\r\n'
  await writeFile(path.join(logs, first), longer)
  await utimes(path.join(logs, first), past, past)
  await reload()
  await row('new', '2 次首领战')
  await byHand(longer)
  await row('read', '2 次首领战')
  await update('已保存到本机')
  await settings()
  await at('.saved-logs li:has-text("2026-01-01")').waitFor()
  await reload()
  await row('read', '2 次首领战')
  // The watched log ends with lines after its last fight.
  const watched = path.join(logs, second)
  const follows = (yes) =>
    at(`[data-log="${second}"][data-state=read][data-followed=${yes}]`).waitFor()
  await follows(true)
  await appendFile(watched, '\r\n01/03/2026 20:00:00.0008  ZONE_CHANGE,0,"",0\r\n')
  const { size } = await stat(watched)
  await desktop(({ info }) => info.state === 'ready' && info.read === size)
  await update('已保存到本机')
  // The game begins another one now, and somebody puts a third beside them. That one is newer than
  // the watched one too, but only what the game writes takes over.
  const copy = path.join(logs, 'WoWCombatLog-010426_200000.txt')
  const [header] = text.split(/(?<=\r\n)/)
  const now = new Date()
  const two = (n) => String(n).padStart(2, '0')
  const date = [now.getMonth() + 1, now.getDate(), now.getFullYear() % 100].map(two)
  const time = [now.getHours(), now.getMinutes(), now.getSeconds()].map(two)
  const next = path.join(logs, `WoWCombatLog-${date.join('')}_${time.join('')}.txt`)
  const clock = `${date[0]}/${date[1]}/${now.getFullYear()} ${time.join(':')}.000${-now.getTimezoneOffset() / 60}`
  await writeFile(next, header.replace(/^.*?(?=  )/, clock))
  await page.waitForTimeout(2000)
  await writeFile(copy, header)
  await at(`[data-log="${second}"][data-followed=false]`).waitFor()
  assert.equal(await page.locator('[data-followed=true]').getAttribute('data-log'), path.basename(next))
  await reload()
  await follows(false)
  await rm(next)
  await rm(copy)
  await page.evaluate(() => window.lens.rescan())
  await follows(true)
  console.log('PASS recent logs offer what was not read yet, and logs that were removed')

  const database = (action) =>
    page.evaluate(async (action) => {
      const op =
        action === 'raise'
          ? indexedDB.open('ForeverLens', 2)
          : indexedDB.deleteDatabase('ForeverLens')
      await new Promise((resolve, reject) => {
        op.onsuccess = resolve
        op.onerror = reject
      })
      op.result?.close()
    }, action)
  await database('raise')
  await update('没有保存。存档来自较新的版本，请更新无限战纪。')
  await reload()
  await at('.message:text-is("存档来自较新的版本，请更新无限战纪。")').waitFor()
  assert.equal(await page.locator('.left-out').count(), 0)
  await settings()
  await at('.saved-logs p:text-is("存档打不开")').waitFor()
  await page.keyboard.press('Escape')
  // There is no demo with a log folder. The page stays empty until the watched log has been read.
  await at('.home-page:not(:has-text("演示")) .home-resume').waitFor()
  await database('delete')
  console.log('PASS an archive of a newer version: no advice to delete it')

  await update('已保存到本机')
  await importLogs('third.txt')
  // Playwright loses a page that crashes. The main process still reaches it.
  const crash = (reopens) =>
    app.evaluate(async ({ BrowserWindow }, event) => {
      const { webContents } = BrowserWindow.getAllWindows()[0]
      const next = new Promise((resolve) => webContents.once(event, () => resolve()))
      webContents.forcefullyCrashRenderer()
      await next
    }, reopens ? 'did-finish-load' : 'render-process-gone')
  const says = async (text) => {
    for (let i = 0; i < 100; i++) {
      const shown = await app.evaluate(({ BrowserWindow }) =>
        BrowserWindow.getAllWindows()[0].webContents.executeJavaScript(
          "document.querySelector('.message')?.innerText",
        ),
      )
      if (shown?.includes(text)) return
      await new Promise((resolve) => setTimeout(resolve, 100))
    }
    assert.fail('Not shown: ' + text)
  }
  // Names stay hidden on whatever page comes back.
  const masked = () =>
    app.evaluate(({ BrowserWindow }) =>
      BrowserWindow.getAllWindows()[0].webContents.executeJavaScript(
        "!!document.querySelector('[title=恢复姓名]')",
      ),
    )
  await click('[title="隐藏角色姓名"]')
  // The question about the import goes with the page. Its answer would save the wrong logs.
  await leave(none)
  await crash(true)
  await says('页面崩溃，已重新打开。没有保存的内容丢了。')
  assert.ok(await masked())
  assert.ok(await app.evaluate(({ app }) => app.asked.pop().signal.aborted))
  await crash(true)
  await says('页面崩溃，这次没有载入存档。')
  assert.ok(await masked())
  await crash(false)
  // The question waits for the window to be shown.
  await app.evaluate(({ app, BrowserWindow }) => {
    app.answer = 0
    BrowserWindow.getAllWindows()[0].emit('show')
  })
  await says('页面崩溃，这次没有载入存档。')
  await app.evaluate(({ app }) => {
    setTimeout(() => {
      throw Object.assign(Error(app.getPath('userData')), { code: 'ENOENT' })
    })
  })
  const [question, box] = await app.evaluate(async ({ app }) => {
    while (app.asked.length < 2) await new Promise((resolve) => setTimeout(resolve, 50))
    return app.asked
  })
  assert.equal(question.message, '页面反复崩溃')
  assert.match(box, /程序出错（ENOENT）[^]+Something went wrong \(ENOENT\)/)
  assert.doesNotMatch(box, /[\\/]/)
  console.log('PASS a page that crashes opens again, then without the archive, then on request')

  // The first start: the sample is on show, then the player picks the folder of the game.
  await app.evaluate(({ app }) => app.exit()).catch(() => {})
  const game = path.join(temp, 'first', '_forever_')
  await mkdir(path.join(game, 'Logs'), { recursive: true })
  await mkdir(path.join(game, 'World of Warcraft.app'))
  await writeFile(path.join(game, 'Wow.exe'), 'TEST (non-executable)')
  await writeFile(path.join(game, 'Logs', first), raidLog(20))
  await start(path.join(temp, 'first', 'profile'))
  // New settings speak the language of the system.
  await at('.lang-btn').selectOption('zh-CN')
  await at('.home-page:has-text("演示")').waitFor()
  await app.evaluate(({ dialog }, dir) => {
    dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [dir] })
  }, game)
  await page.evaluate(() => window.lens.directory(false))
  await at('.home-current:has-text("模拟首领")').waitFor()
  await click('[title="隐藏角色姓名"]')
  await click('.home-resume')
  await click('.record-tabs .damage')
  await at('.raid-member').waitFor()
  const codes = await page.locator('.raid-member[data-member] .raider b').allInnerTexts()
  assert.ok(codes.includes('队员 01'), 'The members of the sample keep the first numbers: ' + codes)
  console.log('PASS the numbers of the own members begin with one after the sample')
} finally {
  await app.evaluate(({ app }) => app.exit()).catch(() => {})
  if (path.dirname(temp) === path.resolve(tmpdir()))
    await rm(temp, { recursive: true, force: true, maxRetries: 5, retryDelay: 500 }).catch(() => {})
}
