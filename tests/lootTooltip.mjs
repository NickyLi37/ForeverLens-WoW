// The packaged journal must be usable with a mouse, keyboard or touchscreen while offline.
import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'
import { bossLoot } from '../src/loot.ts'
import { lootDetails } from '../src/lootDetails.ts'

const browser = await chromium.launch({
  ...(process.env.FL_BROWSER ? { executablePath: process.env.FL_BROWSER } : { channel: 'msedge' }),
  headless: true,
  args: ['--disable-background-networking'],
})
try {
  const page = await browser.newPage({
    viewport: { width: 1440, height: 924 },
    locale: 'zh-CN',
    hasTouch: true,
    offline: true,
    reducedMotion: 'reduce',
    serviceWorkers: 'block',
  })
  const errors = []
  page.setDefaultTimeout(8000)
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('request', (r) => {
    if (/^https?:/.test(r.url())) errors.push('network')
  })
  const one = (selector) => page.locator(selector).first()
  const menu = one('.lang-btn')
  const query = one('.journal-search input')
  const row = one('.loot-match [data-item="278427"] .loot-trigger')
  const tip = page.locator('.loot-tooltip[role="tooltip"]')
  const hidden = () => tip.waitFor({ state: 'detached' })
  const away = () => page.mouse.move(2, 2)
  const center = () =>
    row.evaluate((el) => el.scrollIntoView({ block: 'center', behavior: 'instant' }))
  const verifyPosition = async () => {
    await tip.waitFor()
    assert.equal(await tip.count(), 1)
    assert.equal(await row.getAttribute('aria-describedby'), await tip.getAttribute('id'))
    assert.equal(await row.getAttribute('aria-expanded'), 'true')
    const rect = await tip.boundingBox()
    const anchor = await row.boundingBox()
    const { width, height } = page.viewportSize()
    assert.ok(rect.x >= 0 && rect.x + rect.width <= width, 'Tip extends beyond the viewport')
    assert.ok(rect.y >= 0 && rect.y + rect.height <= height, 'Tip extends beyond the viewport')
    assert.ok(
      rect.x + rect.width <= anchor.x ||
        rect.x >= anchor.x + anchor.width ||
        rect.y + rect.height <= anchor.y ||
        rect.y >= anchor.y + anchor.height,
      'Details must leave the active row visible',
    )
    assert.ok(await tip.evaluate((el) => el.scrollWidth <= el.clientWidth + 1))
  }
  await page.goto(new URL('../dist/ForeverLens.html', import.meta.url).href)
  await one('nav [data-page=journal]').click()
  await away()
  await query.fill('物品：278427')
  await row.waitFor()
  await hidden()
  await row.hover()
  await verifyPosition()
  // The same boss also drops the second result. Neither the panel nor the
  // search field loses focus when the hovered item is replaced.
  await query.fill('物品：278488')
  await one('.loot-match [data-item="278488"]').waitFor()
  await hidden()
  await query.fill('物品：278427')
  for (const [locale, name] of [
    ['zh-CN', '世界之脊巨锤'],
    ['zh-TW', '世脊重錘'],
    ['en', 'Worldspine Maul'],
  ]) {
    await menu.selectOption(locale)
    for (const light of [false, true]) {
      const theme = light ? 'light' : 'dark'
      if ((await one('html').getAttribute('data-theme')) !== theme) await one('.theme-btn').click()
      const item = bossLoot(3349, locale).find((it) => it.id === 278427)
      const lines = lootDetails(item, locale)
      assert.ok(lines.length, 'Weapon details are missing')
      await center()
      await row.locator(light ? '.loot-item b' : 'img').hover()
      await verifyPosition()
      assert.equal(await tip.locator('b').innerText(), name)
      assert.equal(await tip.locator('.loot-tip-head small').innerText(), '#278427')
      assert.equal(await tip.locator('b').getAttribute('class'), 'lo-q' + item.quality)
      assert.deepEqual(
        await tip.locator('.loot-meta span').allTextContents(),
        await row.locator('.loot-meta span').allTextContents(),
      )
      assert.ok((await tip.innerText()).includes(item.slot))
      assert.ok((await tip.innerText()).includes(String(item.level)))
      assert.ok(
        await tip.locator('img').evaluate(async (img) => {
          await img.decode()
          return img.naturalWidth > 0 && img.src.startsWith('data:image/')
        }),
      )
      assert.deepEqual(
        await tip
          .locator('.loot-tip-lines > div')
          .evaluateAll((nodes) =>
            nodes.map((n) => [
              n.firstElementChild.textContent,
              n.children[1]?.textContent || '',
              n.dataset.tone || 'normal',
              n.classList.contains('loot-tip-gap'),
            ]),
          ),
        lines.map((line) => [line.text, line.right || '', line.tone || 'normal', !!line.gap]),
      )
      // Moving into the tooltip must not close it at the far edge of the gutter.
      if (!light) {
        const box = await tip.boundingBox()
        await page.mouse.move(box.x + box.width + 5, box.y + 20)
        await page.waitForTimeout(250)
        await verifyPosition()
      }
      await tip.hover()
      await page.waitForTimeout(250)
      await verifyPosition()
      if (light) await page.keyboard.press('Escape')
      await away()
      await hidden()
      assert.equal(await query.inputValue(), '物品：278427')
    }
  }

  // Pointer and keyboard toggling should not reopen a dismissed tip on the same spot.
  await row.click()
  await verifyPosition()
  await away()
  await page.waitForTimeout(250)
  await verifyPosition()
  await row.click()
  await hidden()
  await row.locator('.loot-item b').hover()
  await page.waitForTimeout(200)
  await hidden()
  await away()
  await one('.loot-count button').press('Tab')
  assert.ok(await row.evaluate((el) => document.activeElement === el))
  await verifyPosition()
  await page.keyboard.press('Escape')
  await hidden()
  assert.ok(await row.evaluate((el) => document.activeElement === el))
  await page.keyboard.press('Space')
  await verifyPosition()
  await page.keyboard.press('Tab')
  await hidden()
  // Searching without moving the pointer must not leave a tip over the results.
  await row.hover()
  await verifyPosition()
  await page.keyboard.press('Control+k')
  await query.fill('物品：266436')
  await query.fill('物品：278427')
  await page.waitForTimeout(200)
  await hidden()
  await row.hover()
  await verifyPosition()
  await page.mouse.wheel(0, 270)
  await hidden()
  await page.waitForTimeout(220)
  assert.equal(await tip.count(), 0, 'Scrolling left a stale item visible')

  // Force a short viewport. Both keyboard and wheel must reach the last line
  // without scrolling the page away from the highlighted item.
  await away()
  await page.setViewportSize({ width: 320, height: 344 })
  await center()
  await row.tap()
  await verifyPosition()
  assert.ok(await tip.evaluate((el) => el.scrollHeight > el.clientHeight))
  const scroll = await page.evaluate(() => scrollY)
  await row.press('End')
  assert.ok(await tip.evaluate((el) => el.scrollTop + el.clientHeight >= el.scrollHeight - 1))
  await row.press('Home')
  assert.equal(await tip.evaluate((el) => el.scrollTop), 0)
  await row.press('PageDown')
  assert.ok(await tip.evaluate((el) => el.scrollTop > 0))
  await row.press('Home')
  await tip.hover()
  await page.mouse.wheel(0, 175)
  await page.waitForFunction(() => document.querySelector('.loot-tooltip')?.scrollTop > 0)
  assert.equal(await page.evaluate(() => scrollY), scroll)
  await row.tap()
  await hidden()
  await row.tap()
  await verifyPosition()
  await page.setViewportSize({ width: 1240, height: 862 })
  await hidden()
  await row.click()
  await verifyPosition()
  await tip.locator('b').click()
  await verifyPosition()
  await page.keyboard.press('Escape')
  assert.ok(await row.evaluate((el) => document.activeElement === el))
  await hidden()
  await row.press('Enter')
  await verifyPosition()
  await one('.loot-count span').click()
  await hidden()
  await row.click()
  await verifyPosition()
  await menu.selectOption('zh-CN')
  await hidden()
  await query.fill('物品：266436')
  await one('.loot-match .loot-trigger').hover()
  await tip.waitFor()
  assert.equal(await tip.locator('.loot-source').innerText(), '任务物品')
  assert.equal(await tip.locator('.loot-shared').innerText(), '多首领掉落')
  await one('.journal-boss').click()
  await hidden()
  await query.fill('物品：278990')
  await one('.loot-match .loot-trigger').hover()
  await tip.waitFor()
  assert.match(await tip.innerText(), /翁布里诺斯的左牙/)
  assert.doesNotMatch(await tip.innerText(), /效果名：/)
  await one('nav [data-page=best]').click()
  await one('.best-search input').fill('#279028')
  await one('[data-best="280897"] .best-matches button').tap()
  assert.equal(await one('.best-detail').getAttribute('data-selected'), '280897')
  await page.setViewportSize({ width: 412, height: 832 })
  const piece = one('.best-doll [data-slot="1"] .best-gear')
  await piece.evaluate((el) => el.scrollIntoView({ block: 'center', behavior: 'instant' }))
  await piece.tap()
  await tip.waitFor()
  assert.equal(await piece.getAttribute('aria-pressed'), 'true')
  assert.equal(await piece.getAttribute('aria-describedby'), await tip.getAttribute('id'))
  await piece.tap()
  await hidden()
  assert.deepEqual(errors, [])
  console.log(
    'PASS offline loot details, 3 languages, 2 themes, keyboard, mouse, touch and scrolling',
  )
} finally {
  await browser.close()
}
