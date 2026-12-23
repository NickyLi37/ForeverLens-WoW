// Use independent, offline contexts. No system locale or player settings are changed.
import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'

const file = new URL('../dist/ForeverLens.html', import.meta.url)
const browser = await chromium.launch({
  ...(process.env.FL_BROWSER ? { executablePath: process.env.FL_BROWSER } : { channel: 'msedge' }),
  headless: true,
  args: ['--disable-background-networking'],
})
try {
  for (const [locale, expected, saved] of [
    ['en-GB', 'en'], ['fr-FR', 'en'], ['zh-CN', 'zh-CN'], ['zh-SG', 'zh-CN'],
    ['zh-TW', 'zh-TW'], ['zh-HK', 'zh-TW'], ['zh-MO', 'zh-TW'],
    ['zh-CN', 'en', 'en'], ['en-US', 'zh-CN', 'zh-CN'], ['de-DE', 'zh-TW', 'zh-TW'],
    ['zh-HK', 'zh-TW', 'unknown'], ['zh-TW', 'zh-TW', 'blocked'],
  ]) {
    const page = await browser.newPage({
      locale, offline: true, reducedMotion: 'reduce', serviceWorkers: 'block',
      viewport: { width: 1160, height: 780 },
    })
    page.setDefaultTimeout(16000)
    const failures = []
    page.on('pageerror', (e) => failures.push(e.message))
    page.on('request', (r) => { if (/^https?:/.test(r.url())) failures.push('network') })
    if (saved) await page.addInitScript((stored) => {
      if (stored === 'blocked')
        Object.defineProperty(window, 'localStorage', { get() { throw new Error('unavailable') } })
      else localStorage.setItem('foreverlens.language', stored)
    }, saved)
    const first = (s) => page.locator(s).first()
    const menu = first('select.lang-btn')
    const check = async (lang) => {
      await first('html[lang="' + lang + '"] .home-page').waitFor()
      assert.equal(await menu.getAttribute('aria-label'), { en:'Language', 'zh-CN':'语言', 'zh-TW':'語言' }[lang])
      assert.match(await page.title(), { en:/WoW Forever/, 'zh-CN':/无限战纪/, 'zh-TW':/無限戰紀/ }[lang])
      const body = await first('.home-page').innerText()
      assert.match(body, { en:/Hyjal Summit/, 'zh-CN':/海加尔峰/, 'zh-TW':/海加爾山之巔/ }[lang])
      assert.deepEqual((await menu.locator('option').allTextContents()).slice(1), ['简体中文','繁體中文','English'])
    }
    await page.goto(file.href)
    await check(expected)
    assert.equal(await menu.inputValue(), ['en','zh-CN','zh-TW'].includes(saved) ? saved : 'auto')
    // What a reader sees while dropping a log and after dropping the wrong one.
    const drop = (type) => page.evaluate((type) => {
      const dataTransfer = new DataTransfer()
      dataTransfer.items.add(new File(['no log'], 'notes.txt', { type: 'text/plain' }))
      document.querySelector('.home-page').dispatchEvent(new DragEvent(type, { dataTransfer, bubbles: true, cancelable: true }))
    }, type)
    await drop('dragover')
    assert.match(await first('.cover').innerText(), { en: /^\s*Drop to import logs\s*$/, 'zh-CN': /松开以导入本地日志/, 'zh-TW': /鬆開以匯入本機記錄檔/ }[expected])
    await drop('drop')
    const refused = await first('.import-report li').innerText()
    assert.match(refused, { en: /This is not a combat log/, 'zh-CN': /这不是战斗日志/, 'zh-TW': /這不是戰鬥/ }[expected], refused)
    if (expected === 'en') assert.doesNotMatch(await first('.import-report').innerText(), /[\u3400-\u9fff]/)
    await first('.import-report button').click()
    if (!saved && locale === 'zh-HK') {
      await first('.theme-btn').click()
      assert.equal(await page.evaluate(() => localStorage.getItem('foreverlens.language')), 'auto')
      await page.evaluate(() => {
        Object.defineProperty(navigator,'languages',{ configurable:true, value:['en-GB'] })
        window.dispatchEvent(new Event('languagechange'))
      })
      await check('en')
      await menu.selectOption('zh-CN')
      await check('zh-CN')
      await first('.home-resume').click()
      await first('.raid-member').waitFor()
      await first('.record-tabs .supplies').click()
      await first('.su-track i').waitFor()
      await first('.su-chips button.su-flask').click()
      await menu.selectOption('zh-TW')
      await first('html[lang=zh-TW] .su-chips button.su-flask').waitFor()
      assert.match(await first('body').innerText(), /自然侵略精煉藥劑/)
      await menu.selectOption('en')
      assert.match(await first('body').innerText(), /Flask of Natural Aggression/)
      await page.reload()
      await check('en')
      assert.equal(await menu.inputValue(), 'en')
      await menu.selectOption('auto')
      await check('zh-TW')
      assert.equal(await first('html').getAttribute('data-theme'), 'light')
    }
    if (saved === 'blocked') {
      await menu.selectOption('en')
      await check('en')
    }
    assert.deepEqual(failures, [])
    await page.close()
    console.log('PASS', locale, saved || 'auto', '→', expected)
  }
} finally {
  await browser.close()
}
