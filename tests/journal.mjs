// Use the packaged HTML with no network. A synthetic cache must never escape the page.
import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
import { newRaidLog } from './fixture.ts'
import { fixture, probeFixture } from './itemCache.mjs'
import { guideDate, guides } from '../src/guidebook.ts'

const browser = await chromium.launch({
  ...(process.env.FL_BROWSER ? { executablePath: process.env.FL_BROWSER } : { channel: 'msedge' }),
  headless: true,
  args: ['--disable-background-networking'],
})
const errors = []
try {
  const page = await browser.newPage({
    locale: 'zh-CN', offline: true, reducedMotion: 'reduce', serviceWorkers: 'block',
    viewport: { width: 1220, height: 900 },
  })
  page.setDefaultTimeout(12000)
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('request', (r) => { if (/^https?:/.test(r.url())) errors.push('network') })
  const one = (s) => page.locator(s).first()
  const menu = one('select.lang-btn')
  const input = one('.journal-search input')
  const open = async () => {
    await one('header nav [data-page=journal]').click()
    await input.waitFor()
  }
  const item = one('.loot-match [data-item="278427"]')
  const caption = one('.loot-match [data-item="278990"] .loot-item b')
  const waitFor = async (selector, text) => {
    await selector.filter({ hasText: text }).waitFor()
    assert.equal(await selector.innerText(), text)
  }
  const cache = one('.loot-native input')
  const supply = async (data) => cache.setInputFiles({
    name: 'DBCache.bin', mimeType: 'application/octet-stream', buffer: Buffer.from(data),
  })
  await page.goto(new URL('../dist/ForeverLens.html', import.meta.url).href)
  await open()
  await input.fill('寒嚎')
  const portrait = one('.journal .foe-detail canvas[data-ready]')
  await portrait.waitFor()
  assert.equal(await portrait.getAttribute('data-mode'), '3d')
  const still = one('.journal-faces button:last-child')
  await still.click()
  assert.equal(await still.getAttribute('aria-pressed'), 'true')
  assert.equal(await page.locator('.journal canvas[data-display]').count(), 0)
  assert.equal(await page.locator('.foe-enlarge').count(), 0)
  await one('.journal-id img').evaluate((img) => img.decode())
  await page.reload()
  await open()
  assert.equal(await still.getAttribute('aria-pressed'), 'true')
  await input.fill('寒嚎')
  await one('.journal-faces button:first-child').click()
  await portrait.waitFor()
  // A missing model must not leave the list tile blank while the same
  // creature renders correctly in the header. Read the actual canvas.
  const pixels = (target) => target.evaluate((el) => {
    const data = el.getContext('2d').getImageData(0, 0, el.width, el.height).data
    let count = 0
    const cells = Array(64).fill(0)
    for (let i = 0; i < data.length; i += 4) {
      if (data[i + 3] > 8) count++
      const x = Math.floor(((i / 4) % el.width) * 8 / el.width)
      const y = Math.floor(i * 8 / data.length)
      cells[y * 8 + x] += (data[i] + data[i + 1] + data[i + 2] + data[i + 3]) / (255 * data.length)
    }
    return { width: el.clientWidth, coverage: count * 4 / data.length, cells }
  })
  // A translucent edge can round differently after a GPU readback. Compare
  // the distribution of colour and opacity across the image.
  const difference = (a, b) => a.cells.reduce((sum, x, i) => sum + Math.abs(x - b.cells[i]), 0)
  // Include a leaping imp and a front-facing spider. Reset must restore
  // their own camera, including formats where a facing of zero is intentional.
  for (const [name, display] of [
    ['卡斯里斯', 136184], ['奥妮克希亚', 8570], ['萨亚德的折磨', 105317],
    ['狱牢头鬼', 130432], ['恐网者卡利斯', 144154],
  ]) {
    await input.fill(name)
    const canvas = 'canvas[data-ready][data-display="' + display + '"]'
    const list = await pixels(one('.journal-picks ' + canvas))
    const head = await pixels(one('.journal-id ' + canvas))
    assert.ok(list.width >= 40 && list.coverage > .2 && head.width > list.width && head.coverage > .2)
    await one('.foe-enlarge').click()
    const large = one('.foe-dialog ' + canvas)
    const before = await pixels(large)
    assert.ok(before.width >= 300 && before.coverage > .2)
    if (display === 105317) {
      await one('.foe-pair button:last-child').click()
      assert.ok((await pixels(one('.foe-dialog canvas[data-display="2834"][data-ready]'))).coverage > .2)
    } else {
      const changed = async (from) => {
        for (let i = 0; i < 65; i++) {
          const result = await pixels(large)
          if (difference(result, from) > .01) return result
          await page.waitForTimeout(40)
        }
        assert.fail('No response to camera controls')
      }
      const r = await large.boundingBox()
      await page.mouse.move(r.x + r.width / 2, r.y + r.height / 2)
      await page.mouse.down()
      await page.mouse.move(r.x + r.width * .63, r.y + r.height / 2)
      await page.mouse.up()
      const turned = await changed(before)
      await page.mouse.wheel(0, -150)
      const closer = await changed(turned)
      await large.click({ button: 'right' })
      assert.ok(difference(await changed(closer), before) < .003)
    }
    // Back in the browser closes the model as Escape does, and the page under it stays.
    if (display === 105317) await page.goBack()
    else await page.keyboard.press('Escape')
    await one('.foe-dialog').waitFor({ state: 'hidden' })
    assert.equal(await input.inputValue(), name)
    assert.ok(difference(await pixels(one('.journal-picks ' + canvas)), list) < .008)
  }
  // Count actual blits, not timing or machine-dependent CPU percentages.
  // The native dialog covers the journal, even though its canvases still
  // intersect the viewport. Only the enlarged model should be animating.
  await input.fill('奥妮克希亚')
  await one('.journal-id canvas[data-display="8570"][data-ready]').waitFor()
  await page.evaluate(() => {
    const ctx = CanvasRenderingContext2D.prototype
    const draw = ctx.drawImage
    window.blits = { list: 0, viewer: 0 }
    ctx.drawImage = function (...args) {
      if (this.canvas.dataset.display) {
        if (this.canvas.closest('.foe-dialog')) window.blits.viewer++
        else window.blits.list++
      }
      return draw.apply(this, args)
    }
    window.restoreBlits = () => { ctx.drawImage = draw }
  })
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await page.waitForFunction(() => window.blits.list >= 4)
  await one('.foe-enlarge').click()
  await page.waitForFunction(() => window.blits.viewer >= 2)
  const idle = await page.evaluate(() => ({ ...window.blits }))
  await page.waitForFunction((n) => window.blits.viewer >= n + 3, idle.viewer)
  assert.equal(await page.evaluate(() => window.blits.list), idle.list)
  await page.keyboard.press('Escape')
  await page.waitForFunction((n) => window.blits.list > n, idle.list)
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.evaluate(() => window.restoreBlits())
  await input.fill('物品：249523')
  await one('[data-item="249523"] .loot-item').hover()
  await one('.loot-tooltip[role=tooltip]').filter({ hasText: '力量提高 25 点' }).waitFor()
  await input.fill('物品：278427')
  const icons = new Set()
  for (const [code, name] of [
    ['zh-CN', '世界之脊巨锤'], ['en', 'Worldspine Maul'], ['zh-TW', '世脊重錘'],
  ]) {
    await menu.selectOption(code)
    await waitFor(item.locator('.loot-item b'), name)
    assert.equal(await input.inputValue(), '物品：278427')
    icons.add(await item.locator('img').evaluate(async (image) => {
      await image.decode()
      return image.currentSrc
    }))
  }
  assert.equal(icons.size, 1)
  assert.ok(icons.values().next().value.startsWith('data:image/'))
  await input.fill('#227')
  await one('.journal-tabs button:last-child').click()
  const groups = page.locator('.loot-groups button')
  const rows = page.locator('.loot-list li')
  await groups.last().waitFor()
  assert.equal(await groups.count(), 3)
  for (const [n, count] of [[1, 4], [2, 20], [0, 24], [2, 20]]) {
    await groups.nth(n).click()
    assert.equal(await rows.count(), count)
    assert.equal(await groups.nth(n).getAttribute('aria-pressed'), 'true')
  }
  // The group of an instance follows its bosses. Its creatures and items lead there.
  const extra = page.locator('.journal-extra')
  await input.fill('Sergeant Bly')
  await one('.loot-match [data-item="274648"]').waitFor()
  assert.equal(await page.locator('.journal-boss').count(), 0)
  assert.equal(await page.locator('.loot-match li').count(), 3)
  // Folded recipes inside the open list of other drops must not look unfolded.
  assert.equal(await one('.loot-related[open] .loot-related summary svg')
    .evaluate((el) => getComputedStyle(el).transform), 'none')
  for (const [code, title, name] of [
    ['zh-CN', '小怪、稀有与宝箱', '布莱中士'], ['en', 'Trash, rares and chests', 'Sergeant Bly'],
    ['zh-TW', '小怪、稀有與寶箱', '布萊中士'],
  ]) {
    await menu.selectOption(code)
    await waitFor(one('.journal-id h2'), title)
    await waitFor(one('.loot-kind h4'), name)
  }
  await one('.loot-count button').click()
  assert.equal(await input.inputValue(), '')
  await one('.journal-cover h2').filter({ hasText: '祖爾法拉克' }).waitFor()
  assert.equal(await page.locator('.journal-boss').count(), 8)
  assert.equal(await extra.getAttribute('aria-pressed'), 'true')
  assert.equal(await page.locator('.loot-kind > .loot-list li').count(), 21)
  // The recipes that a creature shares with bosses fold into one line under its name.
  const shared = page.locator('.loot-kind > .loot-related')
  assert.equal(await shared.count(), 4)
  await shared.first().locator('summary').click()
  await shared.first().locator('[data-item="251401"]').waitFor()
  await input.fill('item:251401')
  await one('.loot-match [data-item="251401"]').waitFor()
  await input.fill('item:16696')
  await one('.journal-tabs').waitFor()
  assert.equal(await page.locator('.journal-boss').count(), 1)
  await extra.click()
  await one('.loot-kind .loot-match [data-item="16696"]').waitFor()
  assert.equal(await page.locator('.loot-match li').count(), 1)
  // An exact name of an item or a creature opens first. The other matches stay in the list.
  await menu.selectOption('zh-CN')
  const cover = one('.journal-cover h2')
  const instances = page.locator('.journal-zone')
  for (const [query, zone, id, count] of [
    ['裹尸布', '血色修道院', 7691, 2], ['大地之石', '黑石深渊', 11786, 2], ['切割者', '祖尔法拉克', 12469, 3],
    ['吉尔', '沉没之城', 286646, 2],
  ]) {
    await input.fill(query)
    await one('.loot-match [data-item="' + id + '"]').waitFor()
    await waitFor(cover, zone)
    assert.equal(await instances.count(), count, query)
  }
  await instances.filter({ hasText: '暴风城监狱' }).click()
  await waitFor(one('.journal-id h2'), '巴吉尔·特雷德')
  await waitFor(cover, '暴风城监狱')
  await menu.selectOption('zh-TW')
  await one('.journal-check input').check()
  await one('.journal .empty .more').waitFor()
  await one('.journal-check input').uncheck()
  for (const query of ['#3312', '3312', 'Mana Wraith', '法力怨魂', '法力怨靈']) {
    await input.fill(query)
    await one('.journal .empty .more').waitFor()
    assert.equal(await page.locator('.journal-boss').count(), 0)
    assert.equal(await rows.count(), 0)
    assert.equal(await groups.count(), 0)
  }
  const dalaran = page.locator('.journal-boss')
  await input.fill('召喚法力怨靈')
  await dalaran.filter({ hasText: '法力元素' }).waitFor()
  assert.equal(await dalaran.count(), 1)
  await input.fill('City of Dalaran')
  await dalaran.last().waitFor()
  assert.equal(await dalaran.count(), 8)
  await menu.selectOption('en')
  await dalaran.last().filter({ hasText: 'Shade of the Archmage' }).waitFor()
  await dalaran.last().click()
  await one('.journal-tabs button:last-child').click()
  await rows.first().waitFor()
  await menu.selectOption('zh-TW')
  const probe = (data) => cache.setInputFiles({
    name: 'ForeverLensProbe.lua', mimeType: 'text/plain', buffer: Buffer.from(data),
  })
  await input.fill('item:278990')
  await waitFor(caption, '奧里諾斯的左獠牙（暫譯）')
  await one('.loot-native summary').click()
  await one('.loot-native code').filter({ hasText: '/zhTW/DBCache.bin' }).waitFor()
  await supply(fixture(1, [[278990, '测试用名', 1]]))
  await one('.loot-native [role=status]').filter({ hasText: '無法讀取' }).waitFor()
  await waitFor(caption, '奧里諾斯的左獠牙（暫譯）')
  await supply(fixture(3, [[278990, '測試物品', 1]]))
  await waitFor(caption, '測試物品')
  await input.fill('測試物品')
  await waitFor(caption, '測試物品')
  await input.fill('物品：278990')
  for (const [locale, expected] of [
    ['zh-CN', '翁布里诺斯的左牙'], ['en', 'Left Tusk of Umbrinoth'], ['zh-TW', '測試物品'],
  ]) {
    await menu.selectOption(locale)
    await waitFor(caption, expected)
  }
  assert.equal(await page.evaluate(() => JSON.stringify(localStorage).includes('測試物品')), false)
  await page.reload()
  await open()
  await input.fill('278990')
  await waitFor(caption, '奧里諾斯的左獠牙（暫譯）')
  await one('.loot-native summary').click()
  await probe(probeFixture(['zhTW:278990:4:72:INVTYPE_TRINKET:237378:4:0:用戶端測試',
    'kill:2959:3312', 'event:2959:3312:273031']))
  await waitFor(caption, '用戶端測試')
  await caption.hover()
  await one('.loot-tooltip[role=tooltip]').filter({ hasText: '用戶端測試' }).waitFor()
  assert.equal(await page.evaluate(() => JSON.stringify(localStorage).includes('用戶端測試')), false)
  await input.fill('#3312')
  await one('.journal .empty .more').waitFor()
  assert.equal(await dalaran.count(), 0)
  // The guide footer names the day that guide was checked, and claims a log check only where one was made.
  await menu.selectOption('zh-CN')
  for (const id of [3341, 3342, 3344]) {
    const { checked = guideDate, evidence } = guides[id]
    await input.fill('#' + id)
    await one('.journal-tabs button:first-child').click()
    await one('.journal-id').filter({ hasText: '#' + id }).waitFor()
    await waitFor(one('.st-refs time'), '核对于 ' + checked)
    assert.equal(await page.locator('.st-refs summary em').count(), +(evidence === 'log'))
  }
  // A holy priest wrote the demo log. The crown stands on the token for her shoulders and on her ring,
  // without a word, and goes when the gear page is hidden.
  const crowned = page.locator('.loot-list li:has(.loot-crown)')
  await input.fill('#3346')
  await one('.journal-tabs button:last-child').click()
  await crowned.first().waitFor()
  assert.deepEqual(await crowned.evaluateAll((list) => list.map((row) => row.dataset.item)), ['279029', '278505'])
  assert.deepEqual(await page.locator('.loot-estimate').allInnerTexts(), ['每次击杀的估算掉率'])
  assert.doesNotMatch(await one('.journal-loot').innerText(), /毕业|BiS/)
  await page.evaluate(() => localStorage.setItem('foreverlens.visibleModules', JSON.stringify({ best: false })))
  await page.reload()
  await open()
  await input.fill('#3346')
  await one('.journal-tabs button:last-child').click()
  await one('[data-item="279029"]').waitFor()
  assert.equal(await crowned.count(), 0)
  // A raid that no list knows comes first, with what the log says about its bosses. A row opens
  // the replay and the way back leads to the same boss.
  await one('input[type=file][accept*=".log"]').setInputFiles({
    name: 'WoWCombatLog-010426_200000.txt', mimeType: 'text/plain', buffer: Buffer.from(newRaidLog()),
  })
  await one('.boss-pick[data-encounter="3990"]').waitFor()
  await open()
  assert.equal(await one('.journal-zone').innerText().then((s) => s.split('\n')[0]), '春季新团本')
  assert.deepEqual(await page.locator('.journal-pick strong').allInnerTexts(), ['试炼守卫', '试炼领主'])
  await one('.journal-pick').click()
  await one('.an-book tbody tr').waitFor()
  assert.deepEqual(await page.locator('.an-book tbody b').allInnerTexts(),
    ['暗影飞箭', '雷鸣震击', '灼热标记', '熔火池', '治疗波', '狂怒'])
  assert.equal(await page.locator('.journal-tabs').count(), 0)
  // Beside the list of bosses the table has far less room than the window. It stays in its card.
  for (const lang of ['en', 'zh-CN']) {
    await page.setViewportSize({ width: 1220, height: 900 })
    await menu.selectOption(lang)
    for (const width of [1340, 1180, 1100, 780, 390, 360]) {
      await page.setViewportSize({ width, height: 900 })
      const wide = await page.locator('.an-book').evaluate((el) =>
        [el.querySelector('table').offsetWidth - el.clientWidth, document.documentElement.scrollWidth - innerWidth])
      assert.ok(wide.every((px) => px <= 0), `${lang} at ${width}: ${wide}`)
    }
  }
  await page.setViewportSize({ width: 1220, height: 900 })
  const row = page.locator('.an-book button').nth(1)
  await row.click()
  await one('.battle-page, .replay, canvas').waitFor()
  assert.equal(await page.locator('.journal').count(), 0)
  await page.keyboard.press('Escape')
  await waitFor(one('.journal-id h2'), '试炼守卫')
  await page.waitForFunction(() => document.activeElement?.ariaLabel === '从 00:10 回放雷鸣震击')
  assert.deepEqual(errors, [])
  console.log('PASS offline loot search, artwork, live language change, filters, guide dates and private cache lifetime')
} finally {
  await browser.close()
}
