// Exercise the extracted material kit offline without using the OS clipboard.
import { chromium } from 'playwright-core'
import { mkdirSync, existsSync, readFileSync, readdirSync } from 'node:fs'
import { createHash } from 'node:crypto'
import assert from 'node:assert/strict'
import pkg from '../package.json' with { type: 'json' }
import { bossLoot } from '../src/loot.ts'
import { lootDetails } from '../src/lootDetails.ts'
const { addonVersion: version } = pkg

const folder = new URL('../release/ForeverLens-' + version + '-submission/', import.meta.url)
const start = new URL('Start.html', folder)
const zip = 'ForeverLens-Addon-' + version + '.zip'
const sha = createHash('sha256').update(readFileSync(new URL(zip, folder))).digest('hex')
// Check every file and the case-sensitive order independently of Python's path sort.
const material = readdirSync(folder).filter((name) => name !== 'SHA256SUMS').sort()
assert.ok(material.includes('SUBMISSION.md') && material.includes('Start.html'))
const previews = material.filter((file) => file.startsWith('Preview-'))
assert.equal(previews.length, 42)
for (const file of previews) assert.match(file, /^Preview-(zh|zhTW|en)-dark-[a-z]+\.png$/)
const expectedSums = material.map((name) => {
  const hash = createHash('sha256').update(readFileSync(new URL(name, folder))).digest('hex')
  return hash + '  ' + name + '\n'
}).join('')
assert.equal(readFileSync(new URL('SHA256SUMS', folder), 'utf8'), expectedSums)
assert.ok(readFileSync(new URL('BEST.md', folder), 'utf8').includes('](Preview-zh-dark-best.png)'))
console.log('PASS', material.length, 'files in the cross-platform submission checksum list')
const browser = await chromium.launch({
  ...(process.env.FL_BROWSER ? { executablePath: process.env.FL_BROWSER } : { channel: 'msedge' }),
  headless: true,
  args: ['--disable-background-networking'],
})
try {
  const page = await browser.newPage({
    offline: true, serviceWorkers: 'block', reducedMotion: 'reduce', locale: 'zh-CN',
    viewport: { width: 1440, height: 930 },
  })
  page.setDefaultTimeout(7000)
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('request', (r) => { if (!r.url().startsWith(folder.href)) errors.push(r.url()) })
  page.on('requestfailed', (r) => errors.push(r.url()))
  await page.addInitScript(() => Object.defineProperty(navigator, 'clipboard', {
    value: { async writeText(text) {
      if (window.blocked) throw Error('Unavailable')
      window.copied = text
    } },
  }))
  await page.goto(start.href)
  assert.equal(await page.locator('html').getAttribute('data-art-profile'), 'full')
  assert.equal(await page.locator('#scenes button').count(), 14)
  assert.doesNotMatch(await page.locator('body').innerText(), /示意图标|illustrative icons/i)
  assert.equal(await page.locator('#package').getAttribute('href'), zip)
  assert.equal(await page.locator('#hash').innerText(), sha)
  await page.locator('#copyHash').click()
  assert.equal(await page.evaluate(() => window.copied), sha)
  mkdirSync('test-results/submission', { recursive:true })
  const select = (id, index) => page.locator('#' + id + ' button').nth(index).click()
  const links = ['authors.curseforge.com', 'www.wclbox.com', 'workshop.xiaoheihe.cn', 'dd.163.com']
  for (let i = 0; i < links.length; i++) {
    await select('platforms', i)
    const href = new URL(await page.locator('#entry').getAttribute('href'))
    assert.equal(href.protocol, 'https:')
    assert.equal(href.host, links[i])
    assert.equal(await page.locator('#language [aria-pressed=true]').getAttribute('data-id'), i ? '1' : '0')
    for (let lang = 0; lang < 3; lang++) {
      await select('language', lang)
      const fields = await page.locator('.field p').allTextContents()
      assert.equal(fields.length, [6, i > 1 ? 8 : 7, 3][lang])
      assert.ok(fields.every((x) => x.trim().length > 1 && !/undefined|@@/.test(x)))
      if (i > 1 && lang === 1) assert.match(fields[0], [/你好.*黑盒工坊/, /你好.*网易 DD/][i - 2])
      await page.locator('.field button').first().click()
      assert.equal(await page.evaluate(() => window.copied), fields[0])
      for (let scene = 0; scene < 14; scene++) {
        await select('scenes', scene)
        const picture = page.locator('#picture')
        const image = await picture.getAttribute('src')
        assert.ok(image.startsWith('Preview-' + ['en','zh','zhTW'][lang] + '-'))
        assert.equal(await page.locator('#full').getAttribute('href'), image)
        await picture.evaluate((el) => el.decode())
        assert.ok(await picture.evaluate((el) => el.naturalWidth === 1356 && el.naturalHeight === 903))
      }
    }
  }
  await select('scenes', 6)
  await page.locator('#zoom').click()
  assert.equal(await page.locator('#photo').isVisible(), true)
  assert.match(await page.locator('#large').getAttribute('src'), /dark-loot\.png$/)
  await page.keyboard.press('ArrowRight')
  assert.match(await page.locator('#download').getAttribute('href'), /dark-logs\.png$/)
  await page.locator('#next').click()
  assert.match(await page.locator('#large').getAttribute('src'), /dark-best\.png$/)
  await page.keyboard.press('ArrowRight')
  assert.match(await page.locator('#large').getAttribute('src'), /dark-talents\.png$/)
  for (const name of ['home', 'listempty', 'spirits', 'settings']) {
    await page.keyboard.press('ArrowRight')
    assert.ok((await page.locator('#large').getAttribute('src')).endsWith('dark-' + name + '.png'))
  }
  await page.keyboard.press('ArrowRight')
  assert.match(await page.locator('#large').getAttribute('src'), /dark-overview\.png$/)
  await page.keyboard.press('ArrowLeft')
  assert.equal(await page.locator('#count').innerText(), '14 / 14')
  await page.keyboard.press('Escape')
  assert.equal(await page.locator('#photo').isVisible(), false)
  assert.equal(await page.evaluate(() => document.activeElement.id), 'zoom')
  let tooltips = 0
  for (const [lang, locale] of ['en','zh-CN','zh-TW'].entries()) {
    await select('language', lang)
    await select('scenes', 6)
    await page.locator('#zoom').click()
    await page.locator('#large').evaluate((img) => img.decode())
    const tips = page.locator('#facts')
    // The first page holds twenty drops in two columns. The three set tokens carry no details.
    const first = 3
    const entries = bossLoot(1084, locale).slice(first, 20)
    assert.equal(entries.length, 17)
    assert.equal(await page.locator('#items button').count(), entries.length)
    for (const [i, item] of entries.entries()) {
      const button = page.locator('#items [data-item="' + item.id + '"]')
      await button.hover()
      await tips.waitFor()
      assert.equal(await tips.locator('h3').innerText(), item.name)
      assert.deepEqual(await tips.locator('p').allTextContents(), lootDetails(item,locale).map(
        ({text,right}) => right ? text + ' · ' + right : text))
      // The rows start at y=181, under the portrait. Measure all four edges
      // in the addon's 904 x 602 space, including the caption.
      assert.ok(await button.evaluate((el,index) => {
        const r = el.getBoundingClientRect(), img = document.querySelector('#large').getBoundingClientRect()
        const column = index % 2, row = Math.floor(index / 2)
        const sx = 904 / img.width, sy = 602 / img.height
        return Math.abs((r.left - img.left) * sx - (277 + column * 306)) < 2 &&
          Math.abs((r.top - img.top) * sy - (181 + row * 34)) < 2 &&
          Math.abs(r.width * sx - 293) < 2 && Math.abs(r.height * sy - 34) < 2
      },first + i), 'Loot trigger must align with the PNG row for ' + locale + ' item ' + item.id)
      assert.ok(await tips.evaluate((el) => el.scrollWidth <= el.clientWidth + 1))
      // The details never cover the row they describe.
      assert.ok(await button.evaluate((el) => {
        const r = el.getBoundingClientRect(), t = document.querySelector('#facts').getBoundingClientRect()
        const img = document.querySelector('#large').getBoundingClientRect()
        return t.left >= img.left && t.right <= img.right &&
          (t.right <= r.left - 6 || t.left >= r.right + 6)
      }), 'Loot details must open beside the row')
      tooltips++
    }
    await page.keyboard.press('Escape')
    assert.equal(await tips.isVisible(), false)
    await page.setViewportSize({ width: 375, height: 760 })
    await page.locator('#items button').first().click()
    assert.equal(await tips.locator('h3').innerText(), entries[0].name)
    await page.locator('#items button').last().click()
    assert.equal(await tips.locator('h3').innerText(), entries.at(-1).name)
    assert.ok(await tips.evaluate((el) => el.scrollWidth <= el.clientWidth + 1 && el.getBoundingClientRect().bottom <= innerHeight))
    await page.keyboard.press('ArrowRight')
    assert.equal(await tips.isVisible(), false)
    await page.keyboard.press('Escape')
    await page.setViewportSize({width:1440,height:930})
  }
  const locals = await page.locator('a:not(#entry)').evaluateAll((els) => els.map((el) => el.href))
  for (const link of locals) assert.ok(link.startsWith(folder.href) && existsSync(new URL(link)), link)
  await page.evaluate(() => { window.blocked = true })
  await page.locator('#copyHash').click()
  assert.equal(await page.evaluate(() => window.getSelection().toString()), sha)
  await page.evaluate(() => window.getSelection().removeAllRanges())
  await select('scenes', 0)
  for (const width of [1440,1280,1061,1024,768,751,640,375,320]) {
    await page.setViewportSize({ width, height:930 })
    for (const platform of [2,0]) {
      await select('platforms', platform)
      const overflow = await page.evaluate(async () => {
        await document.fonts.ready
        await Promise.all([...document.images].map((i) => i.decode()))
        return [...document.querySelectorAll('html,main,aside,section,button,code,h1,h2,.action,p')].filter(
          (el) => el.scrollWidth > el.clientWidth + 1 || el.getBoundingClientRect().right > innerWidth + 1,
        ).map((el) => [el.tagName,el.id,el.innerText.slice(0,30)])
      })
      assert.deepEqual(overflow, [], String(width))
    }
    if ([1440,375].includes(width)) {
      await page.evaluate(() => { document.querySelector('#result').textContent = ''; scrollTo(0,0) })
      await page.screenshot({ path: 'test-results/submission/' + width + '.png' })
    }
  }
  assert.deepEqual(errors, [])
  console.log('PASS offline publishing kit, 4 platforms, 3 languages, 42 images,', tooltips, 'gear tooltips, 9 widths, copy and blocked fallback')
} finally {
  await browser.close()
}
