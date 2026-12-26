// No live data or external account is used in this desktop integration test.
import electronPath from 'electron'
import { _electron } from 'playwright-core'
import { hazardLog, raidLog } from './fixture.ts'
import { exampleBattle } from '../demo.mjs'
import pkg from '../package.json' with { type: 'json' }
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { gunzipSync } from 'node:zlib'
import { createServer } from 'node:http'
import assert from 'node:assert/strict'
const temp = await mkdtemp(path.join(tmpdir(), 'ForeverLens-check-'))
// Typed by hand, the folder of an installation often has a small drive letter.
const executablePath = path.resolve(process.argv[2] || electronPath).replace(/^[A-Z](?=:)/, (s) => s.toLowerCase())
const app = await _electron.launch({
  executablePath,
  args: [
    ...(process.argv[2] ? [] : [process.cwd()]),
    '--test-hidden',
    // Windows cuts a new window to the screen. At 125 % the usual one no longer fits on 1080p.
    ...(process.platform === 'win32' ? ['--force-device-scale-factor=1'] : []),
    '--user-data-dir=' + temp,
  ],
  timeout: 30000,
})
if (process.platform === 'win32') console.log('Started', await app.evaluate(() => process.execPath))
const problems = [],
  posts = [],
  closed = []
const server = createServer(async (req, res) => {
  let body = ''
  for await (const chunk of req) body += chunk
  posts.push({ body, url: req.url, headers: req.headers })
  res.setHeader('Set-Cookie', 'visitor=1; Max-Age=9999')
  res.setHeader('Content-Type', 'application/json')
  if (req.url.startsWith('/moved')) return res.writeHead(307, { Location: '/v1' }).end()
  // These two never end their reply. Only the app can close the connection.
  res.on('close', () => closed.push(req.url.split('/')[1]))
  if (req.url.startsWith('/broken')) return res.writeHead(500).write('x')
  if (req.url.startsWith('/slow')) return res.write('{')
  res.end(JSON.stringify({ choices: [{ message: { content: '00:08.500 查阅原始事件' } }] }))
})
try {
  const page = await app.firstWindow()
  page.on('pageerror', (e) => problems.push(String(e)))
  page.on('request', (r) => {
    if (/^https?:/.test(r.url())) problems.push(r.url())
  })
  page.setDefaultTimeout(18000)
  const at = (s) => page.locator(s).first()
  const click = async (s) => {
    await at(s).waitFor()
    await at(s).dispatchEvent('click')
  }
  const nav = (label) => click('nav button:has-text("' + label + '")')
  await at('.home-page').waitFor()
  assert.equal(await at('.home-foot span').innerText(), 'ForeverLens v' + pkg.version)
  await at('.lang-btn').selectOption('zh-CN')
  assert.equal(await at('html').getAttribute('data-art-profile'), 'full')
  assert.equal(await page.locator('.home-raid').count(), 3)
  assert.equal(await page.locator('.home-dungeon').count(), 6)
  assert.equal(await at('.brand-home').getAttribute('aria-current'), 'page')
  await click('.rail-settings')
  await click('.ctrl-jumps [aria-controls=module-options]')
  await at('#module-options:focus').waitFor()
  await at('[data-module=best]').waitFor()
  assert.equal(await page.locator('[data-module]:checked').count(), 5)
  await click('.module-presets button')
  await click('.dialogHead button')
  assert.equal(await page.locator('nav [data-page=journal], nav [data-page=best], nav [data-page=talents]').count(), 0)
  assert.equal(await page.locator('.home-boss-track [data-state=untried]').count(), 0)
  assert.equal(await page.locator('nav [data-page=battle]').count(), 1)
  await click('.rail-settings')
  await click('[data-module=guide]')
  await click('.dialogHead button')
  await nav('首领图鉴')
  await at('.journal-pane[role=region][aria-label="攻略"]').waitFor()
  assert.equal(await page.locator('.journal-tabs, .journal-extra, .loot-list').count(), 0)
  await click('.rail-settings')
  await click('[data-module=loot]')
  await click('[data-module=guide]')
  await click('.dialogHead button')
  await at('.journal-pane[role=region][aria-label="掉落"]').waitFor()
  assert.equal(await page.locator('.journal-tabs, .journal-pane[aria-label="攻略"]').count(), 0)
  await click('.rail-settings')
  await click('.module-presets button:last-child')
  await click('.dialogHead button')
  await click('.brand-home')
  console.log('PASS module settings, focus mode, independent journal tabs and restore')
  assert.deepEqual(
    await page.locator('.home-start button').allInnerTexts(),
    ['选择日志文件夹', '先看演示'],
  )
  await at('.home-search').focus()
  await page.keyboard.press('Enter')
  await page.getByRole('dialog', { name: '查找副本或首领' }).waitFor()
  await at('.home-finder input:focus').waitFor()
  await page.keyboard.press('Escape')
  await at('.home-search:focus').waitFor()
  assert.equal(await page.locator('.home-boss-track button').count(), 23)
  const track = at('.home-boss-track')
  await track.locator('button').first().focus()
  await page.keyboard.press('End')
  await at('.home-boss-hint').waitFor()
  assert.equal(await track.locator('button:focus').getAttribute('data-encounter'), '3488')
  await page.keyboard.press('Enter')
  await at('.journal-missing').waitFor()
  await click('.brand-home')
  await click('.home-boss-track button[data-encounter="3487"]')
  await at('.boss-name h1:has-text("歌木")').waitFor()
  await click('.brand-home')
  await click('.home-expand')
  assert.equal(await page.locator('.home-dungeon').count(), 29)
  await click('.home-dungeon[data-zone="黑石塔上层"]')
  await at('.journal-cover h2:has-text("黑石塔上层")').waitFor()
  assert.equal(await page.locator('.journal-boss').count(), 5)
  await click('.brand-home')
  await at('.home-page').waitFor()
  assert.equal(await page.locator('.home-dungeon').count(), 29)
  await page.keyboard.press('Control+k')
  await at('.home-finder input').fill('海山 月蚀')
  await at('.home-hit:has-text("月蚀女祭司")').waitFor()
  await at('.home-finder input').press('Enter')
  await at('.boss-name h1:has-text("月蚀女祭司")').waitFor()
  await click('.brand-home')
  await click('.home-search')
  await at('.home-finder input').fill('#3488')
  await at('.home-hit:has-text("查看图鉴")').waitFor()
  await at('.home-finder input').press('Enter')
  await at('.journal-missing').waitFor()
  await click('.brand-home')
  await click('.home-raid[data-zone="深穴"]')
  console.log('PASS home, 32 entrances, boss search to a real pull or untried journal entry')
  await at('.raid-member').waitFor()
  assert.equal(await page.locator('.raid-member').count(), 10)
  // About what a laptop with 1366 by 768 leaves a maximized window.
  const resize = (...size) =>
    app.evaluate(({ BrowserWindow }, size) => {
      const [win] = BrowserWindow.getAllWindows()
      const before = win.getContentSize()
      win.setContentSize(...size)
      return before
    }, size)
  const normal = await resize(1366, 700)
  await at('.small-banner').waitFor()
  await at('.live-bar').waitFor()
  const inView = await page
    .locator('.raid-member')
    .evaluateAll((rows) => rows.filter((r) => r.getBoundingClientRect().bottom <= innerHeight).length)
  assert.ok(inView >= 6, 'Only ' + inView + ' members in view on a small laptop')
  await resize(...normal)
  await at('.wide-banner').waitFor()
  assert.equal(await page.locator('.boss-scroll .boss-pick').count(), 9)
  const notAttempted = at('.boss-pick[data-encounter="3488"]')
  assert.equal(await notAttempted.isDisabled(), true)
  assert.match(await notAttempted.innerText(), /暂无记录/)
  assert.equal(await page.locator('.boss-scroll .state-untried').count(), 1)
  await at('.raid-switch').focus()
  await at('.raid-switch').press('ArrowDown')
  await at('.raid-options .zone-card[aria-pressed=true]').waitFor()
  assert.equal(await page.locator('.zone-card .instance-paint[data-art="original"]').count(), 3)
  await page.keyboard.press('End')
  assert.ok(await at('.zone-card.realm-onyxia').evaluate((b) => document.activeElement === b))
  await page.keyboard.press('Escape')
  await at('.raid-options').waitFor({ state: 'detached' })
  assert.ok(await at('.raid-switch').evaluate((b) => document.activeElement === b))
  console.log('PASS raid directory, disabled untried slot and keyboard navigation')
  await click('.record-tabs .enemies')
  await at('.rs-enemies .rs-rank[aria-pressed=true]').waitFor()
  await click('.rs-details summary')
  await at('.rs-details details[open] .rs-log').waitFor()
  await click('.record-tabs .casts')
  await at('.ct .ct-kpis').waitFor()
  await click('.ct-mode button:last-child')
  await at('.ct-swim .ct-lane-hp').waitFor()
  await click('.ct-mode button:first-child')
  await at('.ct .ct-kpis').waitFor()
  await click('.record-tabs .supplies')
  await click('.resource-switch .mana')
  assert.ok((await page.locator('.rs-mana .rs-rank').count()) > 1)
  assert.equal(await page.locator('.record-tabs .mana').count(), 0)
  assert.ok((await page.locator('.rs-mana summary img.fl-ability').count()) > 2)
  assert.match(await at('.rs-details').innerText(), /坚贞 4 件/)
  assert.match(await at('.rs-details').innerText(), /蓝龙光环/)
  assert.match(await at('.rs-observed').innerText(), /法力回升总计.*2,614/s)
  assert.match(await at('.rs-observed').innerText(), /自然回蓝及其他.*1,991/s)
  await at('.rs-mana .mc-curve').waitFor({ state: 'attached' })
  const chart = at('.rs-mana .mc [role=slider]')
  await chart.press('Home')
  const firstSample = Number(await chart.getAttribute('aria-valuenow'))
  await chart.press('End')
  assert.ok(Number(await chart.getAttribute('aria-valuenow')) > firstSample)
  await click('.rs-mana .mc-markers button')
  assert.equal(await at('.rs-mana .mc-markers button').getAttribute('aria-pressed'), 'true')
  await click('.rs-buff summary')
  assert.match(await at('.rs-buff[open]').innerText(), /已扣除与日志回蓝重叠/)
  await click('.rs-buff summary')
  await at('.rs-mana select').selectOption('17531')
  assert.equal(await page.locator('.rs-mana .rs-rank').count(), 1)
  await click('.rs-highlight summary')
  assert.match(await at('.rs-highlight .rs-log').innerText(), /1,670/)
  await click('.rs-highlight .rs-time')
  await at('.dashboard').waitFor()
  await click('.summary-back')
  assert.equal(await at('.rs-mana select').inputValue(), '17531')
  await at('.rs-mana select').selectOption('0')
  console.log('PASS enemy skills, mana, source ranking, Spirit windows and replay return')
  await click('.record-tabs .aura')
  await at('.fl-effect-list button').waitFor()
  await at('button.fl-band').waitFor()
  await click('.fl-lane-name:not(:disabled)')
  const coveredMember = await at('.fl-unit select').inputValue()
  await click('.fl-span')
  await at('.dashboard').waitFor()
  assert.equal(await at('[aria-label="回放镜头"]').inputValue(), coveredMember)
  await at('.fl-current').waitFor()
  await click('.summary-back')
  assert.equal(await at('.fl-unit select').inputValue(), coveredMember)
  await click('.record-tabs .damage')
  console.log('PASS buff coverage → member → active effects on replay → filtered summary')
  await click('.record-tabs .supplies')
  await at('.su-person').waitFor()
  assert.equal(await page.locator('.su-person').count(), 10)
  await click('header .lensAi')
  await click('.quickPrompts button:has-text("符文")')
  assert.match(await at('.answer').innerText(), /黑暗符文/)
  assert.equal(await page.locator('.answer .stamp').count(), 4)
  await click('.quickPrompts button:has-text("合剂")')
  assert.match(await at('.answer').innerText(), /合剂 · 7 \/ 10 · 快照 6 · 推定 1/)
  assert.equal(posts.length, 0)
  await click('.dialogHead button')
  await click('.su-evidence button:has-text("快照确认")')
  assert.equal(await page.locator('.su-person').count(), 6)
  await click('.su-evidence button:has-text("未见记录")')
  assert.equal(await page.locator('.su-person').count(), 3)
  assert.equal(await at('.su-overview button').getAttribute('aria-pressed'), 'true')
  await click('.su-evidence button:has-text("推定")')
  await at('.su-search input').fill('自然轻功合剂')
  assert.equal(await page.locator('.su-person').count(), 1)
  assert.equal(await page.locator('.su-inferred').count(), 1)
  assert.equal(await at('.su-chips button.su-flask b').innerText(), '1')
  await click('.su-chips button.su-flask')
  const flask = await saveFile('flask.csv', '.su-export')
  assert.match(flask, /自然侵攻合剂/)
  assert.match(flask, /1293741/)
  assert.match(flask, /,"-47","战前施放成功"/)
  assert.doesNotMatch(flask, /特效狂乱药水|黑暗符文|Player-/)
  assert.equal(flask.split('\r\n').length, 2)
  await click('.su-choose')
  await at('.su-check input').uncheck()
  assert.match(await at('.su-buffs li[data-origin="aura"]').innerText(), /战前光环.*推定开场/)
  assert.match(await at('.su-detail .su-none').innerText(), /开场有合剂依据/)
  assert.equal(await page.locator('.su-track button').count(), 0)
  assert.equal(await at('.su-export').innerText(), '个人 CSV')
  assert.equal(await page.locator('.su-person[data-selected=true]').count(), 1)
  const solo = await saveFile('solo.csv', '.su-export')
  assert.equal(solo.split('\r\n').length, 2)
  assert.match(solo, /自然侵攻合剂/)
  assert.doesNotMatch(solo, /战前施放成功|Player-/)
  await click('.su-buffs button')
  await at('.fl-look input').fill('自然轻功合剂')
  assert.match(await at('.fl-effect-title h2').innerText(), /自然侵攻合剂/)
  assert.match(await at('.fl-span').innerText(), /战前光环.*推定开场/)
  await click('.fl-effect-title .fl-link:has-text("查看消耗品")')
  await at('.su-buffs li[data-origin="aura"]').waitFor()
  await click('.su-detail .su-title button:has-text("回到全团")')
  console.log('PASS inferred flask → scoped CSV → prep hidden → aura evidence → supplies')
  await click('.su-chips .su-burst')
  const potions = await saveFile('supplies.csv', '.su-export')
  assert.match(potions, /特效狂乱药水/)
  assert.match(potions, /特效法术爆破药水/)
  assert.doesNotMatch(potions, /黑暗符文|特效治疗药水|Player-/)
  assert.equal(potions.split('\r\n').length, 3)
  console.log('PASS filtered consumables CSV and private, offline quick questions')
  await click('.su-person .su-track button.su-burst:not(.su-pre)')
  await at('.su-detail li[data-active=true] time').waitFor()
  await at('.su-actions button[title*="回放"]').waitFor()
  await click('.su-actions button[title*="回放"]')
  await at('.dashboard').waitFor()
  await click('.summary-back')
  await at('.su-person').waitFor()
  await click('.record-tabs .damage')
  await click('.raid-member')
  await click('.pr-supplies')
  await at('.su-buffs').waitFor()
  await click('.su-back')
  await at('.pr-supplies').waitFor()
  // Back in the table, the keyboard goes on from the member that was open last.
  await click('[aria-label="下一位成员"]')
  const open = await at('.pr-selector label b').innerText()
  await at('.pr-action').press('Enter')
  await page.waitForFunction(
    (name) => document.activeElement?.closest('.raid-member')?.querySelector('b').innerText === name,
    open,
  )
  // A death opens a member too. There is no table to go back to, so its tab takes the focus.
  await click('.record-tabs .death')
  await click('.pr-profile')
  await at('.pr-action').press('Enter')
  await page.waitForFunction(() => document.activeElement?.matches('.record-tabs .death'))
  console.log('PASS supplies, potion timestamp, replay and member detail')
  await nav('战斗总览')
  const attempt = at('.pullPicker select')
  const kill = await attempt.inputValue()
  assert.match(await attempt.locator('option').first().textContent(), /未击杀　最低 50\.0%/)
  await attempt.selectOption({ index: 0 })
  await at('.raid-result.wipe').waitFor()
  assert.equal(await at('.raid-reach').innerText(), '最低 50.0%')
  for (const isEnglish of [false, true]) {
    if (isEnglish) await at('.lang-btn').selectOption('en')
    await click('header .lensAi')
    await click(
      isEnglish
        ? '.quickPrompts button:has-text("Why did we wipe")'
        : '.quickPrompts button:has-text("本场团灭的主要原因是什么")',
    )
    assert.match(
      await at('.answer').innerText(),
      isEnglish ? /First death was|No recorded deaths/ : /首次阵亡|没有阵亡记录/,
    )
    await click('.dialogHead button')
    if (isEnglish) await at('.lang-btn').selectOption('zh-CN')
  }
  await click('.review-cta')
  await at('.rv-lead').waitFor()
  await nav('战斗总览')
  await attempt.selectOption(kill)
  await at('.raid-result.kill').waitFor()
  console.log('PASS bilingual offline wipe questions and return to kill')
  // A death opens the replay a little earlier, playing, on the member. Esc leads back to it.
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await at('.loss-tick').press('Enter')
  await at('.play[title*="暂停"]').waitFor()
  const early = Number(await at('.transport input').inputValue())
  assert.ok(early >= 29.6 && early < 35, 'six seconds before the death at 35.63, not ' + early)
  assert.match(await at('[aria-label="回放镜头"] option:checked').textContent(), /星砂-猫薄荷/)
  // Held down, the key closes the dialog on top and nothing else.
  await at('.pin.death').press('Enter')
  await at('dialog[open]').waitFor()
  for (let i = 0; i < 3; i++) {
    await page.keyboard.down('Escape')
    await page.waitForTimeout(50)
  }
  await page.keyboard.up('Escape')
  assert.equal(await page.locator('dialog[open]').count(), 0)
  assert.ok(await at('.replay').isVisible())
  await page.keyboard.press('Escape')
  await at('.raid-member').waitFor()
  await page.waitForFunction(() => document.activeElement?.className === 'loss-tick')
  await page.emulateMedia({ reducedMotion: null })
  console.log('PASS death to replay and back by keyboard')
  await nav('机制复盘')
  await page.locator('.co-nav button').nth(1).click()
  await click('.co-event-main')
  await click('.co-ruling button:has-text("确认失误")')
  assert.match(await at('.co-ruling b').innerText(), /已确认/)
  await click('.rv-view')
  await at('.dashboard').waitFor()
  await click('.summary-back')
  assert.match(await at('.co-ruling b').innerText(), /已确认/)
  await click('.co-ruling button:has-text("撤销判定")')
  assert.doesNotMatch(await at('.co-ruling b').innerText(), /已确认/)
  await page.locator('.co-nav button').nth(2).click()
  await at('.co-planrow').waitFor()
  await click('.co-peaks button')
  await at('.dashboard').waitFor()
  await click('.summary-back')
  await at('.co-planrow').waitFor()
  await page.locator('.co-nav button').first().click()
  // From a tip to the guide card that it quotes, and back.
  await click('.co-card')
  await at('.st-focus').waitFor()
  await nav('机制复盘')
  await at('.co-card').waitFor()
  console.log('PASS review confirmation, replay, reset and leader plan')
  await click('.rv-tabs button:has-text("漏断")')
  const assigned = at('.rv-assign select')
  await assigned.selectOption({ index: 1 })
  const player = await assigned.inputValue()
  await click('.rv-view')
  await at('.dashboard').waitFor()
  await at('canvas[data-map="grid"]').waitFor()
  await click('.summary-back')
  assert.equal(await assigned.inputValue(), player)
  await nav('首领图鉴')
  await at('.journal-search input').fill('星辰坠落')
  await at('.journal-id:has-text("月蚀女祭司")').waitFor()
  assert.equal(await page.locator('.st-tabs button').count(), 3)
  assert.equal(await page.locator('.st-row').count(), 3)
  await click('.st-tabs [data-role=tank]')
  assert.equal(await page.locator('.st-row').count(), 1)
  await at('.journal-search input').fill('#3348')
  await at('.journal-id:has-text("#3348")').waitFor()
  await at('.st-row[data-role=tank]').waitFor()
  await click('.st-tabs [data-role=tank]')
  assert.equal(await page.locator('.st-row').count(), 3)
  await at('.journal-search input').fill('黑上')
  await at('.journal-cover h2:has-text("黑石塔上层")').waitFor()
  assert.equal(await page.locator('.journal-boss').count(), 5)
  await at('.journal-search input').fill('Onyxia')
  await at('.journal-id:has-text("奥妮克希亚")').waitFor()
  await click('.journal-map')
  await at('.journal-sheet img').waitFor()
  await page.waitForFunction(() => document.querySelector('.journal-sheet img')?.naturalWidth > 0)
  await click('.dialogHead button')
  await at('.lang-btn').selectOption('en')
  await click('.theme-btn')
  await nav('Overview')
  await at('html[lang=en][data-theme=light] .raid-member').waitFor()
  assert.match(await at('.boss-name h1').innerText(), /Songwood/)
  assert.match(await notAttempted.innerText(), /No log/)
  await page.reload()
  await at('html[lang=en][data-theme=light] .home-page').waitFor()
  await click('.home-resume')
  await at('html[lang=en][data-theme=light] .raid-member').waitFor()
  await at('.lang-btn').selectOption('zh-CN')
  await click('.theme-btn')
  await at('html[lang=zh-CN][data-theme=dark] .raid-member').waitFor()
  console.log(
    'PASS assignment, demo grid, journal, Blackrock, Onyxia map and language/theme persistence',
  )
  await click('.raid-member')
  await at('.pr-report').waitFor()
  const who = await at('[aria-label="切换成员"]').inputValue()
  await at('[aria-label="筛选明细"]').fill('1')
  await click('.pr-peak')
  await at('.dashboard').waitFor()
  assert.equal(await at('[aria-label="回放镜头"]').inputValue(), who)
  await click('.summary-back')
  await at('.pr-report').waitFor()
  assert.equal(await at('[aria-label="筛选明细"]').inputValue(), '1')
  assert.equal(await at('[aria-label="切换成员"]').inputValue(), who)
  await click('.record-tabs .heal')
  await at('.team-trend.is-heal').waitFor()
  for (const name of ['death', 'interrupt', 'dispel']) {
    await click('.record-tabs .' + name)
    await at('.pr-logrow[aria-pressed]').waitFor()
  }
  await click('.record-tabs .damage')
  await click('.raid-switch')
  await click('.raid-options .realm-onyxia')
  await page.locator('.raid-member').nth(39).waitFor()
  assert.equal(await page.locator('.boss-pick').count(), 1)
  await click('.raid-switch')
  await click('.raid-options .realm-hyjal')
  await at('.raid-banner.realm-hyjal').waitFor()
  assert.equal(await page.locator('.boss-pick').count(), 13)
  assert.equal(await page.locator('.boss-pick.state-untried:disabled').count(), 8)
  assert.equal(await page.locator('.raid-member').count(), 20)
  await click('.raid-switch')
  await click('.raid-options .realm-deep')
  await at('.raid-banner.realm-deep').waitFor()
  await click('.replay-cta')
  await at('.play[title*="暂停"]').waitFor()
  // Wait for playback to advance, including on a cold Electron canvas.
  const scrub = at('.transport input')
  await page.waitForFunction(() => Number(document.querySelector('.transport input')?.value) >= 0.5)
  await click('.play')
  await at('.play[title*="播放"]').waitFor()
  const paused = Number(await scrub.inputValue())
  assert.ok(paused >= 0.5)
  await page.waitForTimeout(220)
  assert.equal(Number(await scrub.inputValue()), paused)
  await scrub.press('Shift+ArrowRight')
  await page.waitForFunction(
    (t) => Math.abs(Number(document.querySelector('.transport input')?.value) - t - 5) < 0.01,
    paused,
  )
  assert.equal(await page.locator('header nav button').count(), 8)
  await click('header nav [data-page=talents]')
  // Client-provided Traditional Chinese talent names must survive the JSX label pass.
  await at('.lang-btn').selectOption('zh-TW')
  await click('.plan-page [data-class="1484"]')
  await click('.plan-page [data-profile="druid/balance"]')
  await click('.plan-page .best-switch button:has-text("PvE")')
  const splendor = at('.plan-grid [data-spell="1223083"]')
  assert.equal(await splendor.getAttribute('aria-label'), '自然光采 1/1')
  await splendor.focus()
  assert.equal(await at('.loot-tooltip .loot-tip-head b').innerText(), '自然光采')
  const splendorStep = at('.plan-order ol button[aria-label$="自然光采"]')
  assert.match(await splendorStep.getAttribute('aria-label'), /^第 \d+ 點 · 自然光采$/)
  await splendorStep.press('Enter')
  assert.match(await at('.plan-order output b').innerText(), /自然光采 \+1/)
  await at('.lang-btn').selectOption('zh-CN')
  assert.equal(await splendor.getAttribute('aria-label'), '自然的壮美 1/1')
  await click('.plan-page [data-class="1485"]')
  await click('.plan-page [data-profile="hunter/marksmanship"]')
  assert.match(await at('.plan-summary').innerText(), /7\/39\/5/)
  await click('.plan-page .best-switch button:has-text("PvP")')
  assert.match(await at('.plan-summary').innerText(), /0\/40\/11/)
  await click('header nav [data-page=best]')
  await at('.best-switch [data-profile="hunter/marksmanship"][aria-pressed=true]').waitFor()
  await at('.fit-model[data-status=ready] canvas').waitFor()
  await click('.fit-poses button:last-child')
  await at('.fit-poses button:last-child[aria-pressed=true]').waitFor()
  await click('.fit-poses button:first-child')
  await at('.fit-poses button:first-child[aria-pressed=true]').waitFor()
  console.log('PASS talent modes, shared BiS profile and both model stances')
  await nav('数据分析')
  assert.equal(await page.locator('.analysis-tools button').count(), 3)
  await click('[data-tool=compare]')
  await at('header nav [data-page=analysis][aria-current=page]').waitFor()
  await click('.at-head button:has-text("各自整场")')
  await at('.at-metric').waitFor()
  await click('.at-subhead button:has-text("目标伤害")')
  await at('.at-grid .at-skill').waitFor()
  await click('.at-subhead button:has-text("首领血量")')
  await at('.at-hp-plot path').waitFor()
  await click('.at-reading.trace-B button:has-text("最低")')
  const t = Number(await at('.at-hp input').inputValue())
  await click('.trace-B .at-rewind')
  await at('.dashboard').waitFor()
  assert.ok(Math.abs(Number(await at('.transport input').inputValue()) - Math.max(0, t - 3)) < 0.01)
  await click('.summary-back')
  await at('.at-hp-plot').waitFor()
  assert.equal(Number(await at('.at-hp input').inputValue()), t)
  assert.equal(
    await at('.at-head button:has-text("各自整场")').getAttribute('aria-pressed'),
    'true',
  )
  await at('.at-grid .at-skill').waitFor()
  console.log('PASS compare by target, boss health replay and return')
  assert.equal(
    await page.evaluate(() =>
      Object.keys(window.lens).some((key) => ['simulate', 'engines', 'stop'].includes(key)),
    ),
    false,
  )
  console.log('PASS desktop and demo')
  // Real clicks, real clipboard. What the tester had on it never leaves the
  // app's own process and goes back afterwards.
  await app.evaluate(async ({ app, clipboard, ClipboardItem }) => {
    const keep = async (item) =>
      new ClipboardItem(
        Object.fromEntries(
          await Promise.all(item.types.map(async (type) => [type, await item.getType(type)])),
        ),
      )
    // An empty clipboard can still give one item without any type.
    const items = (await clipboard.read()).filter((item) => item.types.length)
    app.testClipboard = await Promise.all(items.map(keep))
  })
  try {
    const copies = async (selector, text) => {
      await at(selector).click()
      await at(selector + ':has-text("已复制")').waitFor()
      assert.match(await app.evaluate(({ clipboard }) => clipboard.readText()), text)
      assert.equal(await page.locator('textarea').count(), 0)
    }
    await nav('战斗总览')
    await click('.record-tabs .supplies')
    await click('.resource-switch .mana')
    await click('[title="隐藏角色姓名"]')
    await click('.rs-primary')
    await at('.rs-copy [role="status"]:has-text("已复制")').waitFor()
    assert.match(await at('.rs-copy [role="status"]').innerText(), /\/fl mana team/)
    const payload = await app.evaluate(({ clipboard }) => clipboard.readText())
    assert.match(payload, /^FLM1,德利纳尔·歌木,[^;]*,1,\d+;P,队员 \d+,/)
    assert.match(payload, /;S,450554,刹那洞见 · 坚贞 4 件,550,50,3;/)
    const blessings = [...payload.matchAll(/;S,25894,[^,]+,(\d+),(\d+),(\d+)/g)]
    assert.ok(blessings.length > 0)
    for (const [, gained, overflow, ticks] of blessings)
      assert.equal(Number(gained) + Number(overflow), Number(ticks) * 36)
    assert.ok(payload.endsWith(';END') && !/Player-|祈风|\.txt/.test(payload))
    await click('[title="恢复姓名"]')
    await click('.record-tabs .loadout')
    await copies('.lo-copy', /^德利纳尔·歌木\r?\n.*装等/)
    await nav('机制复盘')
    await page.locator('.co-nav button').nth(2).click()
    await copies('.co-copy button', /演示·回响 · .*漏断/)
    await nav('首领图鉴')
    await copies('.st-copy', /\n坦克 · /)
  } finally {
    await app.evaluate(({ app, clipboard }) =>
      app.testClipboard.length ? clipboard.write(app.testClipboard) : clipboard.clear(),
    )
  }
  // Only the page fills its hidden window here. The window itself stays as it is.
  await nav('站位回放')
  await click('[title="隐藏角色姓名"]')
  // Assert the canvas actually drew player labels. A pressed toggle alone missed
  // a fast path that used to draw only dots and the boss in precision mode.
  await at('.stage canvas').evaluate((canvas) => {
    const ctx = canvas.getContext('2d')
    const fillText = ctx.fillText
    const names = new Set()
    ctx.fillText = function (text, ...args) {
      if (canvas.dataset.positionMode === 'anchor' && /^队员 \d+/.test(text)) {
        names.add(text)
        canvas.dataset.testLabels = String(names.size)
      }
      return fillText.call(this, text, ...args)
    }
  })
  await click('.floorTools button:has-text("真实站位")')
  await at('.stage canvas[data-position-mode=anchor]').waitFor()
  await at('button[aria-label="角色名称"][aria-pressed=true]').waitFor()
  await page.waitForFunction(() => Number(document.querySelector('.stage canvas')?.dataset.testLabels) > 1)
  await click('button[aria-label="角色名称"]')
  await at('button[aria-label="角色名称"][aria-pressed=false]').waitFor()
  await click('button[aria-label="角色名称"]')
  await at('button[aria-label="角色名称"][aria-pressed=true]').waitFor()
  await click('.floorTools button:has-text("真实站位")')
  await click('[title="恢复姓名"]')
  await at('.replay button[title="全屏回放"]').click()
  await at('.replay:fullscreen button[title="退出全屏"]').click()
  await at('.replay:not(:fullscreen) button[title="全屏回放"]').waitFor()
  console.log('PASS copy buttons reach the clipboard, the replay goes full screen and back')
  assert.deepEqual(
    await page.evaluate(async () => {
      const names = ['clipboard-read', 'geolocation', 'notifications', 'camera', 'microphone']
      const state = async (name) => (await navigator.permissions.query({ name })).state
      const read = navigator.clipboard.readText().then(() => 'granted', (e) => e.name)
      return [...(await Promise.all(names.map(state))), await read]
    }),
    [...Array(5).fill('denied'), 'NotAllowedError'],
  )
  console.log('PASS every other permission stays denied')
  await at('input[type=file]').setInputFiles({
    name: 'generated.txt',
    mimeType: 'text/plain',
    buffer: Buffer.from(raidLog(40)),
  })
  await page.locator('.raid-member').nth(39).waitFor({ state: 'attached' })
  await click('.message')
  const newest = await at('.pullPicker select').inputValue()
  await at('.pullPicker select').selectOption({ index: 0 })
  await at('.raid-result.wipe').waitFor()
  const left = await at('.raid-reach').innerText()
  await click('.brand-home')
  assert.equal(await at('.current-reach').innerText(), left)
  await click('.home-resume')
  await at('.pullPicker select').selectOption(newest)
  await at('.raid-result.kill').waitFor()
  // An import from a different instance replaces the demo. A missing raid
  // opens its journal, never a leftover demo pull or an empty player table.
  await click('.raid-switch')
  assert.equal(await page.locator('.zone-card.no-logs').count(), 3)
  await click('.zone-card.realm-onyxia')
  await at('.journal-missing h3:has-text("暂无记录")').waitFor()
  assert.equal(await page.locator('.journal-boss.untried').count(), 1)
  assert.equal(await page.locator('.journal-history').count(), 0)
  assert.equal(await page.locator('.journal-zone').count(), 32)
  await page.waitForFunction(() => {
    const img = document.querySelector('.journal-cover .instance-paint')
    if (!img) return false
    const wide = img.clientWidth > 512
    return img.dataset.art === (wide ? 'extended' : 'original') && img.naturalWidth === (wide ? 2172 : 512)
  })
  await click('.journal-zone:has-text("海加尔峰")')
  assert.equal(await page.locator('.journal-boss.untried').count(), 13)
  await click('.journal-zone:has-text("深穴")')
  assert.equal(await page.locator('.journal-boss.untried').count(), 9)
  await nav('战斗总览')
  await page.locator('.raid-member').nth(39).waitFor()
  const memberSearch = at('.roster-search input')
  await memberSearch.fill('测试乙')
  assert.deepEqual(await page.locator('.raider b').allTextContents(), ['同名-测试乙'])
  await memberSearch.fill('队员17测试甲')
  assert.deepEqual(await page.locator('.raider b').allTextContents(), ['队员17-测试甲'])
  await click('.raid-member')
  assert.equal(await at('.pr-selector label b').innerText(), '队员17-测试甲')
  await click('.pr-action')
  await memberSearch.fill('')
  await click('[title="隐藏角色姓名"]')
  assert.ok((await page.locator('.raider b').allTextContents()).every((x) => /^队员 \d+$/.test(x)))
  await memberSearch.fill('测试甲')
  assert.equal(await page.locator('.raid-member').count(), 0)
  await memberSearch.fill('')
  await click('[title="恢复姓名"]')
  assert.equal(await page.locator('.raid-member').count(), 40)
  console.log('PASS two-part member names, family search, details and hidden roster')
  console.log('PASS absent raids open a complete journal without creating attempts')
  await nav('数据分析')
  assert.equal(await page.locator('.is-modes button').count(), 8)
  for (const term of ['Melee', '#6603']) {
    await at('.is-searchbox input').fill(term)
    await at('.is-table img[data-icon-source="melee"]').waitFor()
    await page.waitForFunction(
      () => document.querySelector('.is-table img[data-icon-source="melee"]')?.naturalWidth > 0,
    )
  }
  await at('.is-searchbox input').fill('')
  console.log('PASS physical melee icon and exact ID filter')
  await nav('数据分析')
  await click('[data-tool=find]')
  await at('#fastsearch').fill('测试射线 伤害')
  await at('.resultLayout .panelhead:has-text("匹配 593 条")').waitFor()
  await click('.findbar .lensAi')
  await click('.quickPrompts button:has-text("团队受到的伤害")')
  await click('.assistant button:has-text("模型设置")')
  await new Promise((r) => server.listen(0, '127.0.0.1', r))
  await at('.assistant input').fill('http://127.0.0.1:' + server.address().port + '/v1')
  await page.locator('.assistant input').nth(1).fill('mock')
  await click('button:has-text("保存设置")')
  await at('button:has-text("发送给模型")').waitFor()
  for (const mismatch of [{ reviewed: false }, { model: 'previous-choice' }]) {
    await assert.rejects(
      page.evaluate(async (patch) => {
        const { base, model } = await window.lens.settings()
        return window.lens.ask({
          base, model, locale: 'zh-CN', text: 'synthetic', reviewed: true, ...patch,
        })
      }, mismatch),
      /Review this request/,
    )
  }
  assert.equal(posts.length, 0)
  const send = at('button:has-text("发送给模型")')
  const approve = at('.approve-send')
  assert.ok(await send.isDisabled())
  assert.ok((await at('.send-review code').innerText()).startsWith('http://127.0.0.1:'))
  await approve.check()
  assert.ok(await send.isEnabled())
  await at('.assistant textarea').fill('重新核对本场承伤')
  assert.ok(await send.isDisabled())
  assert.ok(!(await approve.isChecked()))
  assert.equal(posts.length, 0)
  await approve.check()
  await click('button:has-text("发送给模型")')
  await at('.answer .stamp').waitFor()
  assert.equal(posts.length, 1)
  assert.ok(await send.isDisabled())
  assert.equal(posts[0].url, '/v1/chat/completions')
  assert.doesNotMatch(posts[0].body, /Player-|同名|测试甲|generated\.txt/)
  await click('.answer .stamp')
  await at('.dashboard').waitFor()
  assert.equal(await at('.transport time').getAttribute('title'), '00:08.500')
  console.log('PASS synthetic raid, filter, private preview and loopback AI')
  const ask = (base) =>
    page.evaluate(async (base) => {
      const model = 'mock'
      await window.lens.configure({ base, model, key: 'test-only', remember: false })
      return window.lens.ask({ base, model, locale: 'zh-CN', text: 'synthetic', reviewed: true })
    }, base)
  const reached = []
  const proxy = createServer().on('connect', (req, socket) => {
    reached.push([req.url, req.headers['user-agent']])
    socket.end('HTTP/1.1 502 Bad Gateway\r\n\r\n')
  })
  await new Promise((r) => proxy.listen(0, '127.0.0.1', r))
  await app.evaluate(
    ({ session }, port) =>
      session.fromPartition('assistant').setProxy({ proxyRules: 'http://127.0.0.1:' + port }),
    proxy.address().port,
  )
  const service = 'http://127.0.0.1:' + server.address().port
  posts.length = 0
  for (const _ of [1, 2]) assert.match(await ask(service + '/v1'), /查阅原始事件/)
  for (const { headers } of posts)
    assert.deepEqual(
      ['cookie', 'user-agent', 'accept-language', 'authorization'].map((name) => headers[name]),
      [undefined, 'ForeverLens', '*', 'Bearer test-only'],
    )
  const until = async (list, count) => {
    while (list.length < count) await new Promise((r) => setTimeout(r, 20))
  }
  closed.length = 0
  await assert.rejects(ask(service + '/moved'), /连接模型失败/)
  await assert.rejects(ask(service + '/broken'), /返回 HTTP 500/)
  await until(closed, 1)
  const stopped = assert.rejects(ask(service + '/slow'), /已停止请求/)
  await until(posts, 5)
  await page.evaluate(() => window.lens.cancel())
  await stopped
  await until(closed, 2)
  assert.deepEqual(closed, ['broken', 'slow'])
  assert.deepEqual(reached, [])
  await assert.rejects(ask('https://model.example/v1'), /系统代理没有连上模型服务/)
  assert.deepEqual(reached, [['model.example:443', 'ForeverLens']])
  proxy.close()
  console.log('PASS system proxy for the assistant, no cookies or redirects, stopping a reply')
  await click('button[title="另存个人复盘"]')
  await click('button:has-text("保存到本机")')
  await at('.message:has-text("已保存到本机")').waitFor()
  await page.reload()
  await at('.home-page').waitFor()
  await click('.home-resume')
  await page.locator('.raid-member').nth(39).waitFor({ state: 'attached' })
  await click('button[title="另存个人复盘"]')
  await click('button:has-text("管理存档")')
  assert.match(await at('.saved-logs li').innerText(), /^2026-01-01 23:59\s+2 场\s+\d+ KB\s+移除$/)
  await click('.saved-logs li button')
  await click('.saved-logs button:has-text("确认移除")')
  await at('.saved-logs p').waitFor()
  await page.reload()
  await click('.home-resume')
  await at('.raid-member').waitFor()
  assert.equal(await page.locator('.raid-member').count(), 10)
  assert.deepEqual(problems, [])
  console.log('PASS restore, remove and renderer requests')
  await at('input[type=file]').setInputFiles({
    name: 'no-source.txt',
    mimeType: 'text/plain',
    buffer: Buffer.from(hazardLog()),
  })
  await at('.message:has-text("已读取")').waitFor()
  await click('.message')
  await at('[aria-label="切换本首领尝试"]').selectOption({ index: 0 })
  await at('.enemy-shields').waitFor()
  assert.match(await at('.enemy-shields').textContent(), /≈00:00\.000.*≈20\.0 秒打破/)
  assert.match(await at('.boss-recovery p').textContent(), /不含打在护盾上的伤害/)
  // The row for hits without a source leads to these hits, not to all of them.
  await nav('数据分析')
  await click('.is-modes button:has-text("承受伤害")')
  await click('.is-group button:has-text("来源")')
  await click('.is-data:has-text("环境 / 无来源")')
  await click('.is-aside button:has-text("相关事件")')
  await at('.resultLayout .panelhead:has-text("匹配 6 条")').waitFor()
  await nav('战斗总览')
  await click('.record-tabs .taken')
  await click('.raid-member:has-text("旅人2")')
  await click('.pr-report button:has-text("按来源")')
  await click('.pr-report button:has-text("环境 / 无来源")')
  await click('.pr-push:has-text("相关事件")')
  await at('.resultLayout .panelhead:has-text("匹配 3 条")').waitFor()
  await click('[data-tool=compare]')
  await at('.at-search input').fill('坠落')
  await at('.at-grid .at-skill:has-text("坠落")').waitFor()
  await nav('机制复盘')
  await at('.rv-evidence button[title*="环境 / 无来源 伤害 坠落"]').waitFor()
  assert.deepEqual(problems, [])
  console.log('PASS hits without a source, falls and a shield from before the pull')
  await page.reload()
  await click('.home-resume')
  await at('.raid-member').waitFor()
  // Intercept test downloads so no file is written to the user's Downloads folder.
  async function saveFile(name, selector, start = click, partition = '') {
    const destination = path.join(temp, name)
    await app.evaluate(({ session, app }, { file, partition }) => {
      const source = partition ? session.fromPartition(partition) : session.defaultSession
      app.testDownload = new Promise((resolve) => {
        // A full offline replay includes the 3D library. Starting a download
        // and finishing the write are separate events, especially on Windows.
        const starting = setTimeout(() => resolve('did not start'), 12000)
        source.once('will-download', (_e, item) => {
          clearTimeout(starting)
          const timer = setTimeout(() => resolve('write did not finish'), 90000)
          app.testName = item.getFilename()
          item.setSavePath(file)
          item.once('done', (_event, state) => {
            clearTimeout(timer)
            resolve(state)
          })
        })
      })
    }, { file: destination, partition })
    await start(selector)
    const status = await app.evaluate(({ app }) => app.testDownload)
    assert.equal(status, 'completed', name)
    return readFile(destination, 'utf8')
  }
  await nav('数据分析')
  await click('[data-tool=find]')
  const csv = await saveFile('check.csv', 'button:has-text("导出 CSV")')
  assert.match(csv, /有效值/)
  assert.match(csv, /裂地/)
  const unpack = (html) =>
    gunzipSync(Buffer.from(html.match(/data-mode="private">([^<]+)/)[1], 'base64')).toString()
  await click('button[title="另存个人复盘"]')
  assert.ok(await at('.option:has-text("不含姓名") input').isChecked())
  assert.equal(await page.locator('dialog:has-text("取得许可")').count(), 0)
  await at('.option:has-text("保留姓名") input').check()
  await at('dialog:has-text("取得许可")').waitFor()
  assert.ok(await at('.option:has-text("精简") input').isChecked())
  await at('.option:has-text("完整") input').check()
  const full = await saveFile('names.html', 'button:has-text("保存 HTML")')
  const named = unpack(full)
  assert.match(await app.evaluate(({ app }) => app.testName), /^ForeverLens-个人复盘-[\d-]{10}\.html$/)
  // A line for the log and one for each of its fights.
  const rows = (text) => text.trim().split('\n').map((row) => JSON.parse(row))
  assert.equal(rows(named)[0].fights, 18)
  assert.equal(rows(named).length, 19)
  assert.match(named, /风栖-长弓-PvP-CN/)
  console.log('PASS CSV and portable replay export with names')
  await at('input[type=file]').setInputFiles({
    name: 'second-fixture.txt',
    mimeType: 'text/plain',
    buffer: Buffer.from(exampleBattle()),
  })
  await at('.message:has-text("已读取")').waitFor()
  await click('.message')
  await nav('机制复盘')
  await page.locator('.co-nav button').nth(1).click()
  await click('.co-event-main')
  await click('.co-ruling button:has-text("确认失误")')
  await click('button[title="另存个人复盘"]')
  await click('button:has-text("保存到本机")')
  await at('.message:has-text("已保存到本机")').waitFor()
  await page.reload()
  await at('.home-page').waitFor()
  await click('.home-resume')
  await nav('机制复盘')
  await page.locator('.co-nav button').nth(1).click()
  await click('.co-event-main')
  assert.match(await at('.co-ruling b').innerText(), /已确认/)
  // Importing the same file again replaces its pulls and keeps their rulings.
  await at('input[type=file]').setInputFiles({
    name: 'second-fixture.txt',
    mimeType: 'text/plain',
    buffer: Buffer.from(exampleBattle()),
  })
  await at('.message:has-text("已读取")').waitFor()
  await click('.message')
  await nav('机制复盘')
  await at('.co-nav > span:has-text("已确认 1 次")').waitFor()
  await at('input[type=file]').setInputFiles({
    name: 'WoWCombatLog-010126_235945.txt',
    mimeType: 'text/plain',
    buffer: Buffer.from(raidLog(20)),
  })
  await at('.message:has-text("已读取")').waitFor()
  await click('.message')
  // Files that cannot be used are listed one by one until the list is closed.
  await at('input[type=file]').setInputFiles(
    [
      ['retail.txt', raidLog(10).replace('PROJECT_ID,18', 'PROJECT_ID,1')],
      ['notes.txt', 'synthetic'],
      ['cut.txt', raidLog(10).replace(/^.*\r\n/, '')],
    ].map(([name, text]) => ({ name, mimeType: 'text/plain', buffer: Buffer.from(text) })),
  )
  await at('.import-report').waitFor()
  assert.deepEqual(await page.locator('.import-report li').allTextContents(), [
    'retail.txt这不是无限服的日志。请从游戏的 _forever_ 文件夹里选。',
    'notes.txt这不是战斗日志。战斗日志的文件名以 WoWCombatLog 开头。',
    'cut.txt日志开头缺失，读不了。',
  ])
  assert.equal(await page.locator('.message').count(), 0)
  await click('.import-report button')
  assert.equal(await page.locator('.import-report').count(), 0)
  // The choice made for the last export is not kept.
  await click('button[title="另存个人复盘"]')
  assert.ok(await at('.option:has-text("不含姓名") input').isChecked())
  assert.ok(await at('.option:has-text("精简") input').isChecked())
  const portable = await saveFile('no-names.html', 'button:has-text("保存 HTML")')
  assert.ok(portable.length < full.length / 3, portable.length + ' of ' + full.length)
  assert.equal(await app.evaluate(({ app }) => app.testName), 'ForeverLens-不含姓名.html')
  assert.equal(rows(unpack(portable)).filter((row) => row.nameless).length, 2)
  assert.doesNotMatch(unpack(portable), /"(?:review|assigned|verdict|decision)":/)
  // Search the page and everything encoded in it, unpacked where it is compressed.
  const layers = [portable]
  for (const [run] of portable.matchAll(/[A-Za-z0-9+/]{40,}={0,2}/g)) {
    const data = Buffer.from(run, 'base64')
    layers.push((data.readUInt16BE() === 0x1f8b ? gunzipSync(data) : data).toString())
  }
  const source = exampleBattle() + raidLog(20)
  const people = [...source.matchAll(/Player-[^,]+,"([^"]+)"/g)].map((m) => m[1])
  const secrets = new Set([
    ...people.flatMap((name) => [name, name.split('-').slice(0, 2).join('-')]),
    ...source.match(/(?:Player|Pet|Creature)-[\dA-F-]+/g),
    ...source.match(/^[\d/]{10}/gm).flatMap((day) => [day, day.replace(/(.+)\/(.+)\/(.+)/, '$3-$1-$2T')]),
    '模拟宠物',
    'second-fixture',
    '010126_235945',
  ])
  const search = new RegExp([...secrets].join('|'))
  assert.match(named, search)
  assert.deepEqual(layers.filter((text) => search.test(text)).map((text) => search.exec(text)[0]), [])
  // The journal uses some of the same words. In the data not even a part of a name is left.
  const parts = [...new Set(people.flatMap((name) => name.split('-').slice(0, 3)))]
  assert.deepEqual(parts.filter((part) => unpack(portable).includes(part)), [])
  // Open it like a teammate would: a plain page without the desktop app around it.
  const opened = app.waitForEvent('window')
  await app.evaluate(({ BrowserWindow }, file) => {
    const webPreferences = { partition: 'reader', sandbox: true, backgroundThrottling: false }
    new BrowserWindow({ width: 1510, height: 986, show: false, webPreferences }).loadFile(file)
  }, path.join(temp, 'no-names.html'))
  const reader = await opened
  reader.on('pageerror', (e) => problems.push(String(e)))
  reader.on('request', (r) => {
    if (/^https?:/.test(r.url())) problems.push(r.url())
  })
  const seen = (s) => reader.locator(s).first()
  const press = (s) => seen(s).dispatchEvent('click')
  // On its own the page follows the language of the system.
  await seen('.lang-btn').selectOption('zh-CN')
  const holes = () =>
    reader.evaluate(() =>
      [...document.images]
        .filter((i) => !i.getAttribute('src') || (i.complete && !i.naturalWidth))
        .map((i) => i.className || i.parentElement.className),
    )
  await seen('.home-raid').waitFor()
  assert.deepEqual(await holes(), [])
  await press('.home-search')
  await seen('.home-hit > i').waitFor()
  assert.deepEqual(await holes(), [])
  // Back closes a dialog on the first page too.
  await reader.evaluate(() => history.back())
  await seen('dialog').waitFor({ state: 'detached' })
  await press('button[title="另存个人复盘"]')
  assert.equal(await reader.locator('.option').count(), 2)
  await press('dialog [title^="关闭"]')
  await press('.home-resume')
  await seen('.raid-member').waitFor()
  // This raid was the evening after next, 43 hours after the first pull of the other log.
  assert.match(await seen('.when').innerText(), /^第 2 天/)
  const codes = (await reader.locator('.raid-member').allInnerTexts()).map((row) => row.split('\n')[0])
  assert.equal(new Set(codes).size, 10)
  assert.deepEqual(codes.filter((name) => !/^(?:坦克|治疗|输出) \d+$/.test(name)), [])
  await press('.record-tabs .loadout')
  await seen('.lo-slot').waitFor()
  await press('.replay-cta')
  await seen('.dashboard').waitFor()
  assert.ok((await seen('[aria-label="回放镜头"]').innerText()).includes(codes[0]))
  // Back and forward walk through the pages. A dialog closes first.
  const walk = async (step, view) => {
    await reader.evaluate((step) => history.go(step), step)
    await seen('[data-view=' + view + ']').waitFor()
  }
  await walk(-1, 'summary')
  await walk(-1, 'home')
  await walk(1, 'summary')
  await press('button[title="战斗列表"]')
  await walk(-1, 'summary')
  await seen('dialog').waitFor({ state: 'detached' })
  // Closed by hand it leaves no step behind.
  await press('button[title="战斗列表"]')
  await press('dialog [title^="关闭"]')
  await reader.waitForFunction(() => history.state.dialog === false)
  await walk(-1, 'home')
  await walk(1, 'summary')
  // Leaving is only held up when something would be lost.
  const free = () =>
    reader.evaluate(() => dispatchEvent(new Event('beforeunload', { cancelable: true })))
  assert.equal(await free(), true)
  await press('nav button:has-text("机制复盘")')
  await reader.locator('.co-nav button').nth(1).click()
  await press('.co-event-main')
  await press('.co-ruling button:has-text("确认失误")')
  assert.match(await seen('.co-ruling b').innerText(), /已确认/)
  assert.equal(await free(), false)
  await press('nav button:has-text("数据分析")')
  await press('[data-tool=compare]')
  assert.match((await reader.locator('.at-intro time').allInnerTexts()).join(' '), /第 2 天.+第 2 天/)
  await press('nav button:has-text("首领图鉴")')
  await press('.journal-zone:has-text("斯坦索姆")')
  await press('[role=tab][data-view=loot]')
  await seen('.loot-list .lo-icon svg').waitFor()
  assert.deepEqual(await holes(), [])
  // The records behind the chances are credited where whoever gets the file can read it.
  await press('button[title="使用帮助"]')
  assert.match(await seen('dialog .prose').innerText(), /EG Link（.+CC BY 4\.0）和 Forever Drop Tables（CC BY-SA 4\.0）/)
  await press('dialog [title^="关闭"]')
  await press('header nav [data-page=talents]')
  await press('.plan-page [data-class="1485"]')
  await press('.plan-page [data-profile="hunter/marksmanship"]')
  await seen('.plan-grid button[data-spell] img').waitFor()
  assert.equal(await reader.locator('.plan-grid button[data-spell] img').count(), 50)
  assert.deepEqual(await holes(), [])
  // A log added here brings names and dates of its own. The next export drops those too.
  await seen('input[type=file]').setInputFiles({
    name: 'WoWCombatLog-010126_235945.txt',
    mimeType: 'text/plain',
    buffer: Buffer.from(raidLog(20)),
  })
  await seen('.message:has-text("已读取")').waitFor()
  await press('button[title="另存个人复盘"]')
  const again = unpack(await saveFile('again.html', 'button:has-text("保存 HTML")', press, 'reader'))
  assert.equal(rows(again).filter((row) => typeof row.fights === 'number').length, 3)
  assert.equal(search.exec(again)?.[0], undefined)
  await reader.close()
  assert.deepEqual(problems, [])
  console.log('PASS export without names: nothing left in any layer, opens, works and exports on its own')
} finally {
  server.close()
  // A window with an unsaved ruling refuses to close, which would hide the failure behind a hang.
  await app
    .evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().forEach((w) => w.destroy()))
    .catch(() => {})
  await app.close()
  if (
    path.dirname(temp) === path.resolve(tmpdir()) &&
    path.basename(temp).startsWith('ForeverLens-check-')
  )
    await rm(temp, { recursive: true, force: true, maxRetries: 5, retryDelay: 500 }).catch(() => {})
}
