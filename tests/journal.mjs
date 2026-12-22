// Use the packaged HTML with no network. A synthetic cache must never escape the page.
import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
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
  await waitFor(caption, '名稱待核實')
  await one('.loot-match .loot-original summary').click()
  await waitFor(one('.loot-match .loot-original span'), 'Left Tusk of Umbrinoth')
  await one('.loot-native summary').click()
  await one('.loot-native code').filter({ hasText: '/zhTW/DBCache.bin' }).waitFor()
  await supply(fixture(1, [[278990, '测试用名', 1]]))
  await one('.loot-native [role=status]').filter({ hasText: '無法讀取' }).waitFor()
  await waitFor(caption, '名稱待核實')
  await supply(fixture(3, [[278990, '測試物品', 1]]))
  await waitFor(caption, '測試物品')
  await input.fill('測試物品')
  await waitFor(caption, '測試物品')
  await input.fill('物品：278990')
  for (const [locale, expected] of [
    ['zh-CN', '名称待核实'], ['en', 'Left Tusk of Umbrinoth'], ['zh-TW', '測試物品'],
  ]) {
    await menu.selectOption(locale)
    await waitFor(caption, expected)
  }
  assert.equal(await page.evaluate(() => JSON.stringify(localStorage).includes('測試物品')), false)
  await page.reload()
  await open()
  await input.fill('278990')
  await waitFor(caption, '名稱待核實')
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
  assert.deepEqual(errors, [])
  console.log('PASS offline loot search, artwork, live language change, filters, guide dates and private cache lifetime')
} finally {
  await browser.close()
}
