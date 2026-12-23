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
const executablePath = path.resolve(process.argv[2] || electronPath)
const app = await _electron.launch({
  executablePath,
  args: [...(process.argv[2] ? [] : [process.cwd()]), '--test-hidden', '--user-data-dir=' + temp],
  timeout: 30000,
})
const problems = [],
  posts = []
const server = createServer(async (req, res) => {
  let body = ''
  for await (const chunk of req) body += chunk
  posts.push({ body, url: req.url })
  res.setHeader('Content-Type', 'application/json')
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
  assert.equal(await at('.home-page footer span:last-child').innerText(), 'ForeverLens v' + pkg.version)
  await at('.lang-btn').selectOption('zh-CN')
  assert.equal(await at('html').getAttribute('data-art-profile'), 'full')
  assert.equal(await page.locator('.home-raid').count(), 3)
  assert.equal(await page.locator('.home-dungeon').count(), 6)
  assert.equal(await at('.brand-home').getAttribute('aria-current'), 'page')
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
  console.log('PASS supplies, potion timestamp, replay and member detail')
  await nav('战斗总览')
  const attempt = at('.pullPicker select')
  const kill = await attempt.inputValue()
  await attempt.selectOption({ index: 0 })
  await at('.raid-result.wipe').waitFor()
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
  await attempt.selectOption(kill)
  await at('.raid-result.kill').waitFor()
  console.log('PASS bilingual offline wipe questions and return to kill')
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
  await nav('数据分析')
  assert.equal(await page.locator('header nav button').count(), 5)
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
    app.testClipboard = await Promise.all((await clipboard.read()).map(keep))
  })
  try {
    const copies = async (selector, text) => {
      await at(selector).click()
      await at(selector + ':has-text("已复制")').waitFor()
      assert.match(await app.evaluate(({ clipboard }) => clipboard.readText()), text)
      assert.equal(await page.locator('textarea').count(), 0)
    }
    await nav('战斗总览')
    await click('.record-tabs .loadout')
    await copies('.lo-copy', /^德利纳尔·歌木\n.*装等/)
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
  await click('button[title="另存个人复盘"]')
  await click('button:has-text("保存到本机")')
  await at('.message:has-text("已保存到本机")').waitFor()
  await page.reload()
  await at('.home-page').waitFor()
  await click('.home-resume')
  await page.locator('.raid-member').nth(39).waitFor({ state: 'attached' })
  await click('.message')
  await click('button[title="另存个人复盘"]')
  // The second half of a double click must not answer the question.
  await at('button:has-text("清除本机存档")').dblclick()
  await click('button:has-text("确认清除存档")')
  await at('.message:has-text("已清除")').waitFor()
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
  assert.match(await at('.boss-recovery p').textContent(), /首领净伤害不含打盾伤害/)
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
        const timer = setTimeout(() => resolve('did not start'), 12000)
        source.once('will-download', (_e, item) => {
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
  await at('.option:has-text("保留姓名") input').check()
  const named = unpack(await saveFile('names.html', 'button:has-text("保存 HTML")'))
  assert.match(await app.evaluate(({ app }) => app.testName), /^ForeverLens-个人复盘-[\d-]{10}\.html$/)
  assert.equal(JSON.parse(named)[0].fights.length, 17)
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
  // The choice made for the last export is not kept.
  await click('button[title="另存个人复盘"]')
  assert.ok(await at('.option:has-text("不含姓名") input').isChecked())
  const portable = await saveFile('no-names.html', 'button:has-text("保存 HTML")')
  assert.equal(await app.evaluate(({ app }) => app.testName), 'ForeverLens-不含姓名.html')
  assert.equal(JSON.parse(unpack(portable)).length, 2)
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
  await press('nav button:has-text("机制复盘")')
  await reader.locator('.co-nav button').nth(1).click()
  await press('.co-event-main')
  await press('.co-ruling button:has-text("确认失误")')
  assert.match(await seen('.co-ruling b').innerText(), /已确认/)
  await press('nav button:has-text("数据分析")')
  await press('[data-tool=compare]')
  assert.match((await reader.locator('.at-intro time').allInnerTexts()).join(' '), /第 2 天.+第 2 天/)
  // A log added here brings names and dates of its own. The next export drops those too.
  await seen('input[type=file]').setInputFiles({
    name: 'WoWCombatLog-010126_235945.txt',
    mimeType: 'text/plain',
    buffer: Buffer.from(raidLog(20)),
  })
  await seen('.message:has-text("已读取")').waitFor()
  await press('button[title="另存个人复盘"]')
  const again = unpack(await saveFile('again.html', 'button:has-text("保存 HTML")', press, 'reader'))
  assert.equal(JSON.parse(again).length, 3)
  assert.equal(search.exec(again)?.[0], undefined)
  await reader.close()
  assert.deepEqual(problems, [])
  console.log('PASS export without names: nothing left in any layer, opens, works and exports on its own')
} finally {
  server.close()
  await app.close()
  if (
    path.dirname(temp) === path.resolve(tmpdir()) &&
    path.basename(temp).startsWith('ForeverLens-check-')
  )
    await rm(temp, { recursive: true, force: true, maxRetries: 5, retryDelay: 500 }).catch(() => {})
}
