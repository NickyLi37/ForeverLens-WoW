// Exercise the same offline HTML used in the desktop shell without touching
// the system clipboard, an installation or real player data.
import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { spiritLog } from './spiritLog.ts'

const file = new URL('../dist/ForeverLens.html', import.meta.url)
const docs = process.argv.includes('--docs')
const shots = process.env.FL_TEST_SHOTS
if (shots) await mkdir(shots, { recursive: true })
const browser = await chromium.launch({
  ...(process.env.FL_BROWSER ? { executablePath: process.env.FL_BROWSER } : { channel: 'msedge' }),
  headless: true, args: ['--disable-background-networking'],
})
try {
  for (const [locale, theme] of [['zh-CN', 'dark'], ['en-US', docs ? 'dark' : 'light'], ['zh-TW', 'dark']]) {
    const page = await browser.newPage({
      viewport: { width: 1440, height: 960 }, locale,
      offline: true, serviceWorkers: 'block', reducedMotion: 'reduce',
    })
    const errors = []
    page.on('pageerror', (e) => errors.push(e.message))
    page.on('request', (r) => { if (/^https?:/.test(r.url())) errors.push('network') })
    page.setDefaultTimeout(14000)
    await page.addInitScript((mode) => {
      localStorage.setItem('foreverlens.theme', mode)
      Object.defineProperty(navigator, 'clipboard', {
        value: { async writeText(text) {
          if (window.deny) throw Error('clipboard unavailable')
          window.copied = text
        } },
      })
    }, theme)
    // The README previews show the Windows build wherever they are captured: Ctrl, not ⌘.
    if (docs) await page.addInitScript(() =>
      Object.defineProperty(Navigator.prototype, 'platform', { get: () => 'Win32' }))
    const all = (s) => page.locator(s)
    const at = (s) => all(s).first()
    const click = (s) => at(s).click()
    const shotsPath = (name) => shots + '/' + name + '-' + locale + '.png'
    try {
      await page.goto(file.href)
      await at('.home-page').waitFor()
      await at('input[type=file]').setInputFiles({
        name: 'synthetic.txt', mimeType: 'text/plain', buffer: Buffer.from(spiritLog()),
      })
      await at('.ws-summary').waitFor()
      assert.equal(await at('.ws-summary').getAttribute('aria-expanded'), 'false')
      if (await at('.message').isVisible()) await click('.message')
      await click('.ws-summary')
      await at('.ws-attempts button').waitFor()
      assert.equal(await all('.ws-attempts button').count(), 2)
      if (await all('.ws-result').count() === 2) await click('.ws-attempts button:enabled')
      await all('.ws-result').nth(3).waitFor()
      await click('nav [data-page=review]')
      await at('.ws-review .ws-detail').waitFor()
      const hide = at('button.square[aria-pressed]')
      if (await hide.getAttribute('aria-pressed') === 'true') await hide.click()
      assert.equal(await all('.ws-result').count(), 4)
      assert.equal(await all('.ws-track button').count(), 2)
      assert.match(await at('.ws-member').innerText(), /Birch/)
      assert.match(await at('.ws-people').innerText(), /Dawn/)
      assert.equal(await at('html').getAttribute('data-theme'), theme)
      // Every row of the table stands in the columns of its head.
      const loose = await at('.ws-list').evaluate((el) => {
        const starts = (row, cells) => [...row.querySelectorAll(cells)].map((x) => x.getBoundingClientRect().left)
        const head = starts(el, '.ws-head > span')
        return [...el.querySelectorAll('.ws-expand')].filter((row) =>
          starts(row, ':scope > :not(svg)').some((left, i) => Math.abs(left - head[i]) > 2)).length
      })
      assert.equal(loose, 0, 'Rows beside the columns of the Wild Spirits')
      if (shots) await page.screenshot({ path: shotsPath('spirits'), animations: 'disabled' })
      if (docs && locale !== 'zh-TW') {
        // The conclusion and the list of events come first on this page.
        await at('.ws-review').evaluate((el) => scrollTo(0, scrollY + el.getBoundingClientRect().top - 88))
        await page.mouse.move(1, 1)
        await page.screenshot({
          path: 'docs/screenshots/spirits-' + (locale === 'en-US' ? 'en' : 'zh') + '.png', animations: 'disabled',
        })
        await page.evaluate(() => scrollTo(0, 0))
      }
      for (const width of [1440, 1160, 960]) {
        await page.setViewportSize({ width, height: 960 })
        const wide = await at('.ws-desk').evaluate((el) => {
          const right = el.getBoundingClientRect().right
          return [...el.querySelectorAll('button, input, .ws-row, .ws-head')].filter((e) =>
            e.getBoundingClientRect().right > right + 2).map((e) => e.className)
        })
        assert.deepEqual(wide, [], locale + ' ' + width)
        assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1))
      }
      await all('.ws-tools button').nth(1).click()
      assert.equal(await all('.ws-result').count(), 1)
      await all('.ws-tools button').nth(2).click()
      assert.equal(await all('.ws-result').count(), 1)
      await at('.ws-unknown').waitFor()
      const search = at('.ws-tools input')
      await search.fill('Coral')
      await click('.ws-none button')
      assert.equal(await all('.ws-result').count(), 4)
      await search.fill('Aster')
      assert.equal(await all('.ws-result').count(), 1)
      await click('.ws-copy button')
      await at('.ws-copy [role=status]').waitFor()
      const unnamed = await page.evaluate(() => window.copied)
      assert.match(unnamed, /^FLW1,3349,08:03:01,27,5,4,5;/)
      assert.doesNotMatch(unnamed, /Aster|Birch|Player-|TestRealm/)
      await at('.ws-copy input').check()
      await page.evaluate(() => { window.deny = true })
      await click('.ws-copy button')
      assert.match(await at('.ws-copy textarea').inputValue(), /Birch-Oak/)
      await hide.click()
      assert.equal(await search.inputValue(), '')
      assert.equal(await all('.ws-copy textarea, .ws-copy input').count(), 0)
      assert.doesNotMatch(await at('.ws-desk').innerText(), /Aster|Birch|Dawn|Coral/)
      await click('.ws-attempts button:enabled')
      await at('.ws-attempts button:disabled').waitFor()
      assert.equal(await all('.ws-result').count(), 2)
      await click('.ws-watch')
      await at('nav [data-page=battle][aria-current=page]').waitFor()
      assert.deepEqual(errors, [])
      console.log('PASS Wild Spirits', locale, theme)
    } catch (error) {
      if (shots) await page.screenshot({ path: shotsPath('failure') })
      console.error(locale, errors)
      throw error
    } finally {
      await page.close()
    }
  }
} finally {
  await browser.close()
}
