// README previews are taken from the installed artwork profile, using the synthetic demo only.
import { execFileSync } from 'node:child_process'
import { chromium } from 'playwright-core'
import { mkdir, readFile } from 'node:fs/promises'
import { gunzipSync } from 'node:zlib'
import { exampleBattle } from '../demo.mjs'
import { verifyEmbeddedArt } from '../scripts/artwork.mjs'
import assert from 'node:assert/strict'

const file = new URL('../dist/ForeverLens.html', import.meta.url)
const html = await readFile(file, 'utf8')
const seeds = [
  ...html.matchAll(
    /id="seed" type="application\/octet-stream" data-mode="(\w+)">([\w+/=]+)<\/script>/g,
  ),
]
assert.ok(
  seeds.length === 1 && seeds[0][1] === 'demo' && html.includes('data-art-profile="full"'),
  'Rebuild the full-art demo before taking README screenshots',
)
assert.ok(
  gunzipSync(Buffer.from(seeds[0][2], 'base64')).toString() === exampleBattle(),
  'Demo seed changed',
)
verifyEmbeddedArt(html)
const tw = process.argv.includes('--tw')
const directory = tw ? 'test-results/zhTW' : 'docs/screenshots'
await mkdir(directory, { recursive: true })
const browser = await chromium.launch({
  ...(process.env.FL_BROWSER ? { executablePath: process.env.FL_BROWSER } : { channel: 'msedge' }),
  headless: true,
})
try {
  for (const lang of tw ? ['zhTW'] : ['zh', 'en']) {
    const page = await browser.newPage({
      viewport: { width: 1440, height: 924 },
      reducedMotion: 'reduce',
      deviceScaleFactor: 1,
      locale: tw ? 'zh-TW' : 'zh-CN',
      offline: true,
      serviceWorkers: 'block',
    })
    page.setDefaultTimeout(10000)
    // The previews show the Windows build wherever they are captured: Ctrl, not ⌘.
    await page.addInitScript(() =>
      Object.defineProperty(Navigator.prototype, 'platform', { get: () => 'Win32' }),
    )
    const errors = []
    page.on('pageerror', (e) => errors.push(e.message))
    await page.route(/^https?:/, (route) => {
      errors.push('network')
      return route.abort()
    })
    const at = (s) => page.locator(s).first()
    const click = (s) => at(s).click()
    // The guide page is taller than a README preview may be, so it keeps to the window.
    const shoot = async (key, selector, fullPage = true) => {
      await at(selector).waitFor()
      await page.mouse.move(1, 1)
      await page.evaluate(async () => {
        await document.fonts.ready
        await Promise.all([...document.images].map((img) => img.decode()))
        scrollTo(0, 0)
      })
      await page.waitForTimeout(180)
      if (key === 'loot') {
        await at('.loot-match [data-item="17075"] .loot-trigger').hover()
        const tip = at('.loot-tooltip[role="tooltip"]')
        await tip.waitFor()
        assert.match(await tip.innerText(), /93\s*–\s*175/)
        await tip.locator('img').evaluate((img) => img.decode())
      }
      assert.equal(await page.locator('html').getAttribute('data-theme'), 'dark', 'Publish only dark screenshots')
      assert.deepEqual(errors, [])
      assert.equal(await page.locator('html').getAttribute('lang'), tw ? 'zh-TW' : lang === 'zh' ? 'zh-CN' : 'en')
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 1440)
      assert.ok(
        await page.evaluate(() =>
          [...document.images].some((img) => /^data:image\/(jpeg|png|webp);/.test(img.src)),
        ),
        'Missing game art',
      )
      if (['member', 'replay'].includes(key)) console.log('Page height', key, await page.evaluate(() => document.documentElement.scrollHeight))
      await page.screenshot({
        path: directory + '/' + key + '-' + lang + '.png',
        animations: 'disabled',
        fullPage,
      })
      console.log('Captured', lang, key)
    }
    await page.goto(file.href)
    await at('.home-page').waitFor()
    if (lang === 'en') {
      await click('[title="隐藏角色姓名"]')
      await page.locator('.lang-btn').selectOption('en')
    }
    await shoot('home', '.home-raid')
    await click('.home-resume')
    await shoot('overview', '.raid-member')
    await click('.raid-member')
    await shoot('member', '.pr-kpis')
    await click('.pr-top .pr-action')
    await click('.replay-cta')
    await at('.play svg.lucide-pause').waitFor()
    await click('.play')
    const scrub = at('.transport input')
    await scrub.press('Home')
    for (let i = 0; i < 7; i++) await scrub.press('Shift+ArrowRight')
    await page.waitForFunction(() => Math.abs(Number(document.querySelector('.transport input')?.value) - 35) < 0.02)
    await scrub.blur()
    await shoot('replay', '.replay canvas')
    await click('header nav [data-page=summary]')
    await at('.raid-member').waitFor()
    await click('.record-tabs .supplies')
    await shoot('supplies', '.su-track i')
    await click('.resource-switch .mana')
    await at('.mana-member .line').waitFor({ state: 'attached' })
    await shoot('mana', '.mana-sources button[title*="#450554"]')
    await click('.boss-pick[data-encounter="3490"]')
    await click('.record-tabs .enemies')
    await click('.rs-enemies .rs-rank[data-npc="264530"]')
    await at('.rs-enemies[data-direction=taken] .enemy-pick').waitFor()
    await click('.rs-details summary')
    await shoot('enemies', '.rs-details details[open] .rs-log')
    await click('.boss-pick[data-encounter="3487"]')
    await click('.record-tabs .supplies')
    await click('.resource-switch .mana')
    await click('header nav [data-page=night]')
    assert.equal(await at('header nav [data-page=night]').getAttribute('title'),
      lang === 'en' ? 'Daily summary' : tw ? '今日總結' : '今日总结')
    await shoot('night', '.nt-pulls')
    await click('header nav [data-page=review]')
    await page.locator('.co-nav button').nth(1).click()
    await click('.co-skill details[open] summary')
    await shoot('review', '.co-event-main')
    await page.setViewportSize({ width: 1440, height: 1190 })
    await page.locator('header nav [data-page=journal]').click()
    await click('.journal-zone:has-text("' + (tw ? '海加爾山之巔' : lang === 'zh' ? '海加尔峰' : 'Hyjal') + '")')
    await click(
      '.journal-boss:has-text("' +
        (tw ? '月蝕女祭司' : lang === 'zh' ? '月蚀女祭司' : 'Priestess of the Eclipse') +
        '")',
    )
    await at('.journal-map').waitFor()
    assert.equal(await page.locator('.journal-boss').count(), 13)
    await shoot('guide', '.st-row', false)
    await at('.journal-search input').fill('1084')
    await click('.foe-enlarge:has(canvas[data-display="8570"][data-ready])')
    await shoot('portrait', '.foe-dialog canvas[data-display="8570"][data-ready]', false)
    await page.keyboard.press('Escape')
    await at('.foe-dialog').waitFor({ state: 'hidden' })
    await at('.journal-search input').fill(lang === 'en' ? 'item:17075' : '物品：17075')
    await at('.journal-loot .loot-match [data-item="17075"]').waitFor()
    await shoot('loot', '.journal-loot img', false)
    await page.setViewportSize({ width: 1440, height: 924 })
    await click('header nav [data-page=best]')
    await click('.best-classes [data-class="1485"]')
    await click('.best-switch [data-profile="hunter/marksmanship"]')
    await click('.best-doll [data-best="280897"] .best-gear')
    await page.locator('.fit-model[data-status=ready] canvas[data-renderer][data-pose=idle]').waitFor()
    await shoot('best', '.best-doll [data-best="280897"]', false)
    await page.setViewportSize({ width: 1440, height: 1000 })
    await click('header nav [data-page=talents]')
    await at('.plan-grid').waitFor()
    assert.match(await at('.plan-summary').innerText(), /7\/39\/5/)
    await shoot('talents', '.plan-grid [aria-current=step]')
    await page.close()
  }
} finally {
  await browser.close()
}
if (!tw) execFileSync(process.execPath, ['--experimental-strip-types', 'tests/spirits.mjs', '--docs'], { stdio: 'inherit' })
