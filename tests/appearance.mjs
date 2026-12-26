// Run after npm run build. Uses only the synthetic offline report and a fresh browser context.
import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
import { access } from 'node:fs/promises'
import { exampleBattle } from '../demo.mjs'
import { laterLog, nightLog } from './fixture.ts'
const url = new URL('../dist/ForeverLens.html', import.meta.url)
await access(url)
const lang = process.argv.includes('--en')
  ? 'en'
  : process.argv.includes('--tw')
    ? 'zh-TW'
    : 'zh-CN'
const dark = process.argv.includes('--dark')
const launchOptions = process.env.FL_BROWSER
  ? { executablePath: process.env.FL_BROWSER }
  : { channel: 'msedge' }
const browser = await chromium.launch({
  ...launchOptions,
  headless: true,
  args: ['--disable-background-networking'],
})
const p = await browser.newPage({
  viewport: { width: 1500, height: 1024 },
  locale: 'zh-CN',
  deviceScaleFactor: 1,
  reducedMotion: 'reduce',
})
p.setDefaultTimeout(12000)
const errors = [],
  measures = []
async function watch(page) {
  page.on('pageerror', (e) => errors.push(e.message))
  await page.route(/^https?:/, (route) => {
    errors.push(route.request().url().split('?')[0])
    return route.abort()
  })
}
await watch(p)
const at = (s) => p.locator(s).first()

// Check the actual rendered corners, including compact controls nested in cards.
// Timeline points and map markers are intentionally round.
async function verifyCorners(view, page = p) {
  const issues = await page.evaluate(() => {
    const bad = []
    for (const el of document.querySelectorAll('body *')) {
      if (!(el instanceof HTMLElement) || el.closest('.pr-points')) continue
      const side = Math.min(el.offsetWidth, el.offsetHeight)
      if (side < 14) continue
      const style = getComputedStyle(el)
      if (style.visibility !== 'visible') continue
      const limit = Math.min(8, side / 3)
      for (const corner of style.borderRadius.split(/[ /]+/)) {
        const radius = parseFloat(corner) * (corner.endsWith('%') ? side / 100 : 1)
        if (radius > limit) {
          bad.push([el.className || el.tagName, style.borderRadius, side])
          break
        }
      }
    }
    return bad.slice(0, 10)
  })
  assert.deepEqual(issues, [], 'Oversized corners on ' + view + ': ' + JSON.stringify(issues))
}

async function verifyJournal(resize) {
  const input = at('.journal-search input')
  const guide = at('.journal-tabs [data-view=guide]')
  const loot = at('.journal-tabs [data-view=loot]')
  const selected = at('.journal-id')
  const roles = {
    en: ['Tank', 'Damage', 'Healer'],
    'zh-CN': ['坦克', '输出', '治疗'],
    'zh-TW': ['坦克', '傷害輸出', '治療'],
  }[lang]
  assert.ok(
    await p
      .locator('.journal-zone')
      .nth(2)
      .locator('span')
      .evaluate((el) => {
        const text = document.createRange()
        text.selectNodeContents(el)
        return text.getClientRects().length === 1
      }),
    "Onyxia's Lair should fit on one line on a wide screen",
  )
  const metadata = await p.locator('.journal-boss span small').allTextContents()
  assert.ok(metadata.every((s) => (lang === 'en' ? /drops?/.test(s) : /掉落/.test(s))))
  assert.ok(metadata.every((s) => !(lang === 'en' ? /[㐀-鿿]/ : /[a-z]/i).test(s)))
  await input.fill('星辰墜落')
  assert.match(await selected.innerText(), /#3341\b/)
  assert.deepEqual(await p.locator('.st-tabs button').allTextContents(), roles)
  assert.deepEqual(await p.locator('.st-row b').allTextContents(), roles)
  // Capture the text in this disposable page, without touching the OS clipboard.
  await p.evaluate(() => {
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: {
        writeText: async (value) => {
          window.copiedTips = value
        },
      },
    })
  })
  await at('.st-copy').click()
  const tips = await p.evaluate(() => window.copiedTips)
  assert.equal(tips.split('\n')[0], await at('.journal-id h2').innerText())
  for (const role of roles) assert.ok(tips.includes('\n' + role + ' · '))
  await at('.st-tabs [data-role=tank]').click()
  await guide.press('End')
  assert.equal(await loot.getAttribute('aria-selected'), 'true')
  assert.ok(await loot.evaluate((el) => el === document.activeElement))
  await loot.press('Home')
  assert.equal(await guide.getAttribute('aria-selected'), 'true')
  assert.deepEqual(await p.locator('.st-row b').allTextContents(), roles.slice(0, 1))
  await input.fill('＃３３４８')
  assert.match(await selected.innerText(), /#3348\b/)
  await input.press('Escape')
  assert.equal(await input.inputValue(), '')
  const visible = () =>
    at('.journal-picks').evaluate((list) => {
      const row = list.querySelector('[aria-pressed=true]').getBoundingClientRect()
      const rect = list.getBoundingClientRect()
      return row.top >= rect.top - 1 && row.bottom <= rect.bottom + 1
    })
  await resize(412)
  assert.ok(await visible(), 'Current encounter should be visible in the collapsed list')
  await resize(1500)
  await p.locator('.journal-zone').nth(3).click()
  await p.locator('.journal-boss').last().click()
  await p.locator('.journal-zone').nth(6).click()
  assert.ok(await visible(), 'A new instance should reveal the selected encounter')
  await p.locator('.journal-boss').last().press('Home')
  assert.ok(await at('.journal-boss').evaluate((el) => el === document.activeElement))
  // The Wild King below has no recorded kill, so his items show no chance.
  await input.fill('item:277172')
  assert.equal(await at('[data-item="277172"] .loot-rate').innerText(), '100%')
  const names = { en: 'Worldspine Maul', 'zh-CN': '世界之脊巨锤', 'zh-TW': '世脊重錘' }
  for (const q of ['item:278427', '278427', ...Object.values(names)]) {
    await input.fill(q)
    assert.equal(await loot.getAttribute('aria-selected'), 'true', q)
    assert.match(await selected.innerText(), /#3349\b/, q)
    assert.equal(await at('.loot-match [data-item="278427"] .loot-item b').innerText(), names[lang])
  }
  const item = at('[data-item="278427"]')
  assert.ok(
    await item.locator('img').evaluate(async (img) => {
      await img.decode()
      return img.naturalWidth > 0 && img.src.startsWith('data:image/')
    }),
  )
  assert.ok(Number(await item.getAttribute('data-quality')) > 0)
  assert.equal(await p.locator('.loot-match li').count(), 1)
  assert.ok(await p.locator('.loot-related li').count())
  await at('.loot-related summary').click()
  assert.ok(await at('.loot-related li').isHidden())
  assert.ok(await item.isVisible())
  await at('.loot-count button').click()
  assert.equal(await input.inputValue(), '')
  assert.match(await selected.innerText(), /#3349\b/)
  assert.equal(
    await p.locator('.loot-list li').count(),
    Number(await loot.locator('small').innerText()),
  )
  await at('.journal-boss').click()
  assert.equal(await loot.getAttribute('aria-selected'), 'true')
  await input.fill('item:266436')
  const bosses = p.locator('.journal-boss')
  assert.ok((await bosses.count()) > 1, 'A shared item should find multiple bosses')
  await bosses.nth(1).click()
  assert.ok(await at('.loot-match [data-item="266436"] .loot-shared').isVisible())
  assert.equal(await loot.getAttribute('aria-selected'), 'true')
  await resize(320)
  await verifyCorners('narrow loot')
  assert.ok(await at('.journal-info').evaluate((el) => el.scrollWidth <= el.clientWidth + 1))
  await resize(1500)
  await input.fill('item:27842700')
  assert.equal(await bosses.count(), 0)
  await input.fill('#3312')
  assert.equal(await bosses.count(), 0)
  await input.fill('City of Dalaran')
  assert.equal(await bosses.count(), 8)
  assert.equal(await bosses.filter({ hasText: /Loot unverified|掉落待核实|掉落待核實/ }).count(), 0)
  await input.press('Escape')
  await loot.press('ArrowLeft')
  assert.equal(await guide.getAttribute('aria-selected'), 'true')
}

async function verifyReplay(resize) {
  const time = at('.transport input')
  const position = () => at('.transport').evaluate((el) => el.offsetTop)
  for (const width of [1366, 1024, 412, 320]) {
    await resize(width)
    await time.press('Home')
    const before = await position()
    await time.evaluate((el) => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(el, '13.5')
      el.dispatchEvent(new Event('input', { bubbles: true }))
    })
    await at('.replay .replayAdvice').waitFor()
    assert.equal(await p.locator('.stage .replayAdvice').count(), 0)
    assert.equal(await position(), before, 'Advice moved the scrubber at ' + width)
    assert.ok(
      await at('.stage').evaluate((el) => {
        const stage = el.getBoundingClientRect()
        return [...el.querySelectorAll('.stagehead button, .stagehead select')].every((b) => {
          const rect = b.getBoundingClientRect()
          return !rect.width || (rect.left >= stage.left - 1 && rect.right <= stage.right + 1)
        })
      }),
      'A replay tool was clipped at ' + width,
    )
    await time.press('End')
    assert.equal(await position(), before)
  }
  await resize(1500)
}

async function verifyAssistant() {
  // The web page has nowhere to send a question to, so it offers no preview of a request.
  await at('.lensAi').click()
  await at('.assistant textarea').waitFor()
  assert.equal(await p.locator('.assistant details').count(), 0)
  await p.keyboard.press('Escape')
  await at('dialog[open]').waitFor({ state: 'hidden' })
  // This fixture lives only in the offline HTML page. No provider is contacted,
  // and no user settings, credentials, or files are read or written.
  await p.evaluate(() => {
    let locked = true
    if (window.lens) throw Error('Use the standalone demo for this test')
    window.lens = {
      settings: async () => ({
        base: 'https://example.invalid',
        model: 'demo',
        hasKey: false,
        stored: true,
      }),
      forget: async () => {
        if (locked) {
          locked = false
          throw Error('EPERM fixture/provider.dat')
        }
        return { base: '', model: '', hasKey: false, stored: false }
      },
      cancel: async () => {},
    }
  })
  await at('.lensAi').click()
  const field = at('.assistant textarea')
  assert.ok(await field.getAttribute('aria-label'))
  if (lang === 'en') assert.doesNotMatch(await field.getAttribute('placeholder'), /[㐀-鿿]/)
  await at('.assistant .providerRow .more').click()
  const model = p.locator('.assistant input').nth(1)
  const forget = p.locator('.assistant .providerRow .more').last()
  assert.equal(await model.inputValue(), 'demo')
  await forget.click()
  const error = await at('.assistant [role=alert]').innerText()
  assert.match(error, /Could not clear|无法清除|無法清除/)
  assert.ok(!error.includes('provider.dat'))
  assert.equal(await model.inputValue(), 'demo')
  assert.ok(await at('.assistant .option input').isChecked())
  await forget.click()
  await at('.assistant [role=status]').waitFor()
  assert.equal(await model.inputValue(), '')
  assert.equal(await p.locator('.assistant [role=alert]').count(), 0)
  await p.keyboard.press('Escape')
  await at('dialog[open]').waitFor({ state: 'hidden' })
  await p.evaluate(() => {
    delete window.lens
  })
}

// Rows of the fight list with a name cut off or two texts on top of each other.
const crowded = () =>
  p.locator('.fightRow').evaluateAll((rows) =>
    rows
      .filter((row) => {
        const name = row.querySelector('strong')
        const boxes = [...row.children].map((el) => {
          const text = document.createRange()
          text.selectNodeContents(el)
          return text.getBoundingClientRect()
        })
        const meet = (a, b) =>
          a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom
        return (
          name.scrollWidth > name.clientWidth ||
          boxes.some((a, i) => a.width && boxes.slice(i + 1).some((b) => b.width && meet(a, b)))
        )
      })
      .map((row) => row.innerText.replace(/\s+/g, ' ')),
  )

async function verifyLabels(resize) {
  const labels = {
    'zh-CN': ['团队', '秒伤', '秒疗', '每秒承伤', '每秒伤害'],
    'zh-TW': ['團隊', '秒傷', '秒療', '每秒承傷', '每秒傷害'],
    en: ['Raid ', 'DPS', 'HPS', 'DTPS', 'DPS'],
  }[lang]
  for (const [key, index] of [
    ['heal', 2],
    ['taken', 3],
    ['damage', 1],
  ]) {
    await at('.record-tabs .' + key).click()
    assert.equal(await at('.team-stat span').innerText(), labels[0] + labels[index])
    assert.equal(await at('[data-sort=rate]').textContent(), labels[index])
    if (key === 'heal') {
      const rows = await p.locator('.raid-member').evaluateAll((list) =>
        list.map((row) =>
          [2, 3].map((i) => Number(row.children[i].textContent.replaceAll(',', ''))),
        ),
      )
      const sums = rows.map(([healing, shields]) => healing + shields)
      assert.ok(rows.some(([, shields]) => shields > 0), 'The demo should show shields')
      assert.deepEqual(sums, sums.toSorted((a, b) => b - a), 'Healing is ranked with shields')
      assert.equal(await at('[data-sort=share]').getAttribute('aria-pressed'), 'true')
      await resize(412)
      for (const i of [2, 3]) assert.ok(await at('.raid-member').locator('> span').nth(i).isVisible())
      await resize(1500)
    }
    if (key === 'taken') {
      await resize(320)
      assert.ok(
        await at('[data-sort=rate]').evaluate((el) => {
          const text = document.createRange()
          text.selectNode(el.firstChild)
          return text.getClientRects().length === 1 && el.scrollWidth <= el.clientWidth + 1
        }),
        'DTPS label and sort arrow should fit on one line',
      )
      await resize(1500)
    }
  }
  await at('.raid-member').click()
  assert.equal(await at('.pr-kpis small').innerText(), labels[4])
  await at('.pr-top .pr-action').click()
  await at('.record-tabs .loadout').click()
  const slots = p.locator('.lo-doll .lo-slot[data-item]')
  assert.ok(await slots.count())
  assert.ok(
    await slots.evaluateAll((items) =>
      items.every(
        (el) => el.getAttribute('aria-label').startsWith(el.querySelector('b').innerText) &&
          el.getAttribute('aria-label').includes('#' + el.dataset.item),
      ),
    ),
    'Gear tooltips must preserve the displayed item name and ID',
  )
  for (const target of [slots.first(), at('.lo-weapons [data-item]'), at('.lo-node.full, .lo-node.some')]) {
    await target.hover()
    const preview = p.locator('.loot-tooltip')
    await preview.waitFor()
    assert.ok((await preview.locator('.loot-tip-lines').innerText()).trim())
    assert.equal(await preview.locator('.loot-tip-head small').innerText(),
      '#' + await target.evaluate((el) => el.dataset.spell || el.dataset.item))
    await p.keyboard.press('Escape')
    await preview.waitFor({ state: 'detached' })
  }
  await p.evaluate(() => {
    navigator.clipboard.writeText = async () => {
      throw Error('Clipboard blocked')
    }
  })
  await at('.lo-copy').click()
  const copy = at('.lo-manual textarea')
  await copy.waitFor()
  assert.ok(
    await copy.evaluate(
      (el) => document.activeElement === el && el.selectionEnd === el.value.length,
    ),
  )
  assert.equal((await copy.inputValue()).split('\n').length, 11)
  await copy.press('Escape')
  assert.ok(await at('.lo-copy').evaluate((el) => el === document.activeElement))
  await p.evaluate(() => {
    delete navigator.clipboard
  })
  await at('.lo-best').click()
  await at('.best-hero aside').waitFor()
  assert.match(await at('.best-hero aside b').innerText(), /^\d+\s*\/\s*1[67]$/)
  await at('nav [data-page=summary]').click()
  await at('.record-tabs .damage').click()
  await verifyAssistant()
}

// A page of its own, because the longer evening takes the place of the demo report. It goes
// through every language and theme by itself, so the run without options is enough.
async function verifyNight() {
  const page = await browser.newPage({
    viewport: { width: 1280, height: 800 },
    locale: 'zh-CN',
    deviceScaleFactor: 1,
    reducedMotion: 'reduce',
  })
  page.setDefaultTimeout(12000)
  await watch(page)
  const at = (s) => page.locator(s).first()
  const rows = page.locator('.nt-boss')
  const columns = (id) => page.locator(`.nt-boss[data-encounter="${id}"] .nt-pulls button`)
  const settle = () =>
    page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))))
  const load = async (name, text) => {
    const buffer = Buffer.from(text)
    await at('input[type=file]').setInputFiles({ name, mimeType: 'text/plain', buffer })
    await at('.message').click()
  }
  await page.goto(url.href, { timeout: 45000 })
  await at('.home-page').waitFor()
  assert.equal(await at('nav [data-page=night]').getAttribute('title'), '今日总结')
  await at('nav [data-page=night]').click()
  assert.equal(await at('.nt-head em').innerText(), '演示')
  assert.equal(await rows.count(), 14)
  assert.equal(await page.locator('.nt-switch').count(), 0)

  await load('evening.txt', nightLog())
  await at('nav [data-page=night]').click()
  await at('.nt-switch').waitFor()
  assert.equal(await page.locator('.nt-head em').count(), 0)
  assert.equal(await at('.nt-head h1').innerText(), '1 月 7 日 周三')
  assert.deepEqual(
    (await page.locator('.nt-totals dd').allInnerTexts()).map((s) => s.replace(/\s+/g, '')),
    ['7/10', '27次', '3小时6分钟', '1小时43分钟'],
  )
  assert.deepEqual(
    await page.locator('.nt-pulls').evaluateAll((list) => list.map((el) => el.childElementCount)),
    [1, 1, 2, 3, 2, 1, 3, 14],
  )
  assert.equal(await page.locator('.nt-pulls [data-result=kill] svg').count(), 7)
  assert.equal(
    await columns(3490).nth(12).getAttribute('title'),
    '第 13 次 · 未击杀 · 06:07 · 首领最低 9.6%（06:06，75% 以后）',
  )
  // The two bosses of this encounter share one health bar.
  assert.deepEqual(
    await columns(3485).evaluateAll((list) => list.map((b) => [b.title, b.ariaLabel === b.title])),
    [
      ['第 1 次 · 未击杀 · 03:07 · 首领最低 30.0%（03:06）', true],
      ['第 2 次 · 击杀 · 04:06', true],
    ],
  )
  assert.equal(await columns(3485).locator('[data-unknown]').count(), 0)

  // A column opens its pull, the blank rest of the line the last one. The way back leads to
  // the same place and to the column of the pull. It is still there after a jump into the
  // replay, which has a way back of its own.
  const line = rows.last()
  const { width, height } = await line.boundingBox()
  const back = at('.summary-back')
  const replay = async () => {
    await at('.record-tabs .death').click()
    await at('.pr-logrow').click()
    await at('button:has-text("回看前 8 秒")').click()
    await at('.app[data-view=battle]').waitFor()
    assert.equal(await back.innerText(), '返回明细')
    await back.click()
    await at('.app[data-view=summary]').waitFor()
  }
  for (const [open, pull, leave] of [
    [() => columns(3490).nth(4).click(), 5, () => back.click()],
    [() => line.click({ position: { x: width - 110, y: height / 2 } }), 14, () => back.click()],
    [() => columns(3490).nth(4).press('Enter'), 5, () => replay().then(() => back.press('Enter'))],
    [() => columns(3490).nth(4).click(), 5, () => at('nav [data-page=night]').click()],
  ]) {
    await line.scrollIntoViewIfNeeded()
    const place = await page.evaluate(() => scrollY)
    assert.ok(place > 0)
    await open()
    await at('.raid-member').waitFor()
    assert.ok((await at('.pullPicker').innerText()).includes(pull + ' / 14'))
    assert.equal(await page.evaluate(() => scrollY), 0)
    assert.equal(await back.innerText(), '返回今日总结')
    await leave()
    await at('.nt').waitFor()
    await page.waitForFunction((y) => scrollY === y, place)
    const column = columns(3490).nth(pull - 1)
    assert.ok(await column.evaluate((el) => el === document.activeElement))
  }
  assert.deepEqual(await columns(3490).evaluateAll((list) => list.map((b) => b.tabIndex)), [
    ...Array(13).fill(-1),
    0,
  ])
  await columns(3490).last().press('ArrowLeft')
  assert.ok(await columns(3490).nth(12).evaluate((el) => el === document.activeElement))

  const [older, newer] = [at('.nt-switch button'), page.locator('.nt-switch button').last()]
  assert.ok(await newer.isDisabled())
  await older.click()
  assert.equal(await at('.nt-head h1').innerText(), '1 月 5 日 周一')
  assert.ok(await older.isDisabled())
  await rows.locator('.nt-name').click()
  await at('.raid-result.kill').waitFor()
  await at('.summary-back').click()
  assert.equal(await at('.nt-head h1').innerText(), '1 月 5 日 周一')
  await newer.click()
  assert.equal(await rows.count(), 8)

  // Capture the text in this disposable page, without touching the OS clipboard.
  await page.evaluate(() => {
    navigator.clipboard.writeText = async (value) => {
      if (window.copied) throw Error('Clipboard blocked')
      window.copied = value
    }
  })
  await at('.nt-copy').click()
  await at('.nt-copy:has-text("已复制")').waitFor()
  const copied = await page.evaluate(() => window.copied)
  assert.match(copied, /^1 月 7 日 周三 · 奥妮克希亚的巢穴 1\/1 · 深穴 6\/9\n/)
  assert.doesNotMatch(copied, /队员|测试甲/)
  await at('.nt-copy').click()
  const manual = at('.nt-manual textarea')
  assert.equal(await manual.inputValue(), copied)
  await manual.press('Escape')
  assert.equal(await page.locator('.nt-manual').count(), 0)
  assert.ok(await at('.nt-copy').evaluate((el) => el === document.activeElement))

  async function look(evening, widths, expected) {
    for (const theme of ['dark', 'light']) {
      if ((await at('html').getAttribute('data-theme')) !== theme) await at('.theme-btn').click()
      for (const [language, words] of Object.entries(expected)) {
        await at('.lang-btn').selectOption(language)
        await at(`html[lang="${language}"] .nt`).waitFor()
        const content =
          (await at('.nt').innerText()) +
          (await page.locator('.nt [title]').evaluateAll((list) => list.map((el) => el.title).join()))
        assert.match(content, words)
        if (language === 'en') assert.doesNotMatch(content, /[㐀-鿿]/)
        if (language === 'zh-TW') assert.doesNotMatch(content, /[开战击杀领时钟亚复]/)
        for (const width of widths) {
          const view = [evening, theme, language, width].join(' ')
          await page.setViewportSize({ width, height: 900 })
          await settle()
          // Every line of text stays inside its panel and clear of the others and the columns.
          const issues = await page.evaluate(() => {
            const bad = []
            const lines = [...document.querySelectorAll('.nt-pulls button')].map((column) => {
              const { left, right, top, bottom } = column.getBoundingClientRect()
              return { text: 'column', left, right, top, bottom }
            })
            if (document.documentElement.scrollWidth > innerWidth + 1) bad.push('page')
            const root = document.querySelector('.nt')
            const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT)
            while (walker.nextNode()) {
              const text = walker.currentNode.textContent.trim()
              if (!text) continue
              const range = document.createRange()
              range.selectNodeContents(walker.currentNode)
              const panel = walker.currentNode.parentElement
                .closest('.nt-head, .nt-totals, .nt-kills, .nt-bosses, .nt-causes')
                .getBoundingClientRect()
              for (const { left, right, top, bottom, width } of range.getClientRects()) {
                if (!width) continue
                if (left < panel.left + 8 || right > panel.right - 8 || bottom > panel.bottom)
                  bad.push(['outside', text])
                for (const other of lines)
                  if (
                    Math.min(right, other.right) - Math.max(left, other.left) > 1 &&
                    Math.min(bottom, other.bottom) - Math.max(top, other.top) > 5
                  )
                    bad.push(['overlap', text, other.text])
                lines.push({ text, left, right, top, bottom })
              }
            }
            return bad
          })
          assert.deepEqual(issues, [], view)
          await verifyCorners(view, page)
          if (width === 1280 || width === 375) await measure(at('.nt'), view)
        }
      }
    }
  }
  await look('evening', [1600, 1280, 1024, 768, 375, 320], {
    'zh-CN': /击杀首领[^]*未击杀[^]*死因/,
    'zh-TW': /擊殺首領[^]*未擊殺[^]*死因/,
    en: /Bosses killed[^]*Not killed[^]*Causes of death/,
  })

  // The switch was in use. A later evening comes up by itself all the same.
  await at('.lang-btn').selectOption('zh-CN')
  await load('later.txt', laterLog())
  await at('nav [data-page=night]').click()
  assert.equal(await at('.nt-head h1').innerText(), '1 月 9 日 周五')
  assert.ok(await newer.isDisabled())
  // Only a raid has a total.
  assert.equal(await at('.nt-totals dd').innerText(), '3')
  assert.deepEqual(
    (await page.locator('.nt-bosses h2').allInnerTexts()).map((s) => s.replace(/\s+/g, ' ')),
    ['诺莫瑞根 击杀 1', '挖掘场：湿地 击杀 1', '深穴 1 / 9'],
  )
  assert.deepEqual(
    (await page.locator('.nt-parts li').allInnerTexts()).map((s) => s.replace(/\s+/g, '')),
    ['首领战19%21分钟', '小怪3%3分钟', '脱战20%22分钟', '无记录58%1小时2分钟'],
  )
  assert.equal(await at('.nt-parts [title]').getAttribute('title'), '20:18 – 21:20')
  await look('later', [1280, 768, 375, 320], {
    'zh-CN': /无记录[^]*击杀\s*之后最低 5\.0%[^]*坠落/,
    'zh-TW': /無紀錄[^]*擊殺\s*之後最低 5\.0%[^]*墜落/,
    en: /Not logged[^]*Killed\s*then lowest 5\.0%[^]*Falling/,
  })
  await page.close()
  const faint = measures.splice(0).filter((row) => !(row.low >= row.min))
  assert.deepEqual(faint.map((m) => [m.id, m.text, m.low, m.min]), [])
  console.log('PASS night in every language, theme and width')
}

// Exercise actual keyboard and pointer transitions. The visual pass then starts
// on the same demo report, with the rail reset to its default expanded state.
async function verifyWorkspace() {
  const focused = (selector) => at(selector).evaluate((el) => document.activeElement === el)
  const resize = async (width) => {
    await p.setViewportSize({ width, height: 920 })
    await p.waitForFunction(
      (layout) => document.querySelector('.app')?.dataset.layout === layout,
      width >= 1300 ? 'wide' : width >= 985 ? 'compact' : 'top',
    )
    await p.evaluate(
      () => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))),
    )
    assert.ok(
      await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1),
      'Page overflow at ' + width,
    )
    const nav = at('.workspace-header nav')
    assert.equal(await nav.locator('button').count(), 8)
    assert.ok(
      await nav.evaluate((el) => el.scrollWidth <= el.clientWidth + 1),
      'Navigation cropped at ' + width,
    )
    // Every entry shows a name, which a narrow rail shortens and puts under the icon.
    assert.ok(
      await p.locator('.workspace-header nav button').evaluateAll((buttons) =>
        buttons.every((b) => {
          const name = b.querySelector('span').getBoundingClientRect()
          const rect = b.getBoundingClientRect()
          return name.width > 0 && name.left >= rect.left && name.right <= rect.right + 1
        }),
      ),
      'A navigation entry without its name at ' + width,
    )
    assert.ok(
      await at('.lang-picker').evaluate((el) => {
        const { x, y, width, height } = el.getBoundingClientRect()
        return (
          width >= 32 &&
          height >= 32 &&
          document.elementFromPoint(x + width / 2, y + height / 2) === el.querySelector('select')
        )
      }),
      'Language picker is too small or obscured at ' + width,
    )
  }
  await at('.lang-btn').focus()
  assert.ok(
    await at('.lang-picker').evaluate((el) => parseFloat(getComputedStyle(el).outlineWidth) >= 2),
    'The transparent language control needs a visible focus indicator',
  )
  await verifyCorners('home')
  await at('.rail-toggle').click()
  await at('[data-layout=compact] .rail-toggle').waitFor()
  await p.reload({ timeout: 45000 })
  await at('[data-layout=compact] .rail-toggle').waitFor()
  assert.equal(await at('.lang-btn').inputValue(), lang)
  await at('.rail-toggle').click()
  await at('[data-layout=wide] .home-recent').waitFor()
  for (const height of [690, 730, 768, 800, 801, 850, 900, 904, 955, 1024]) {
    await p.setViewportSize({ width: 1500, height })
    assert.ok(
      await at('.workspace-rail').evaluate((el) => el.scrollHeight <= el.clientHeight + 2),
      'Sidebar cropped at a height of ' + height,
    )
  }
  await at('nav [data-page=summary]').press('ArrowDown')
  assert.ok(await focused('nav [data-page=battle]'))
  await at('nav [data-page=battle]').press('End')
  assert.ok(await focused('nav [data-page=talents]'))
  await p.keyboard.press('Enter')
  await at('.plan-grid').waitFor()
  await verifyCorners('Talent builds')
  await at('.plan-page .best-classes [data-class="1485"]').click()
  await at('.plan-page [data-profile="hunter/marksmanship"]').click()
  assert.match(await at('.plan-summary').innerText(), /7\/39\/5/)
  await at('.plan-page .best-switch [role="group"]:last-child button:last-child').click()
  assert.match(await at('.plan-summary').innerText(), /0\/40\/11/)
  const node = at('.plan-grid [aria-current="step"]')
  await node.focus()
  await at('.loot-tooltip[role="tooltip"]').waitFor()
  assert.match(await at('.loot-tip-lines').innerText(), /Rank 1|等[级級] 1/)
  await p.keyboard.press('Escape')
  await at('.loot-tooltip').waitFor({ state: 'detached' })
  const spell = await node.getAttribute('data-spell')
  await at('.plan-order > div button:last-of-type').click()
  assert.notEqual(await node.getAttribute('data-spell'), spell)
  for (const width of [1440, 1024, 847, 680, 412, 320]) {
    await resize(width)
    assert.equal(await p.locator('.plan-grid button[data-spell]').count(), 50)
  }
  await resize(1500)
  await at('nav [data-page=talents]').press('ArrowUp')
  assert.ok(await focused('nav [data-page=best]'))
  await p.keyboard.press('Enter')
  await at('.best-doll').waitFor()
  assert.equal(await p.locator('.best-classes button').count(), 9)
  await verifyCorners('BiS')
  const paintings = new Set()
  const outfits = new Set()
  for (const option of await p.locator('.best-classes button').all()) {
    await option.click()
    for (const tab of await p.locator('.best-switch [data-profile]').all()) {
      await tab.click()
      const id = await tab.getAttribute('data-profile')
      const key = await at('.best-hero img').getAttribute('data-art')
      assert.ok(key && !paintings.has(key), id)
      paintings.add(key)
      assert.equal(await p.locator('.best-left .best-gear').count(), 7, id)
      assert.equal(await p.locator('.best-right .best-gear').count(), 7, id)
      assert.equal(await p.locator('.best-weapons > div').count(), 3, id)
      const avatar = at('.fit-model[data-status=ready] canvas')
      await avatar.waitFor()
      const info = await avatar.evaluate((canvas) => {
        const slots = [...document.querySelectorAll('.best-doll [data-slot]')]
        const ids = [0, 2, 3, 4, 5, 6, 7, 8, 9, 14, 15, 16].map((n) =>
          slots.find((el) => Number(el.dataset.slot) === n)?.dataset.best ?? '0')
        return { ...canvas.dataset, key: ids.join('-'), width: canvas.width, height: canvas.height }
      })
      assert.equal(info.key, info.outfit, id)
      assert.ok(info.width > 150 && info.height > 150 && ['webgl', 'cpu'].includes(info.renderer), id)
      outfits.add(info.key)
      assert.ok(await at('.best-hero img').evaluate(async (img) => {
        await img.decode()
        const rect = img.getBoundingClientRect(), banner = img.parentElement.getBoundingClientRect()
        return img.naturalWidth === 1614 && img.naturalHeight === 776 &&
          rect.top <= banner.top + 1 && rect.bottom >= banner.bottom - 1
      }), id)
    }
  }
  assert.equal(paintings.size, 28)
  assert.equal(outfits.size, 28)
  await at('.best-classes [data-class="1485"]').click()
  await at('[data-profile="hunter/marksmanship"]').click()
  const model = at('.fit-model[data-status=ready] canvas')
  const box = await model.boundingBox()
  const fromX = box.x + .25 * box.width, atY = box.y + .5 * box.height
  const initial = await model.getAttribute('data-yaw')
  await p.mouse.move(fromX, atY)
  await p.mouse.down()
  await p.mouse.move(fromX + box.width / 2, atY, { steps: 6 })
  await p.mouse.up()
  await p.waitForFunction(() => Number(document.querySelector('.fit-model canvas').dataset.yaw) > 2.6)
  await p.mouse.wheel(0, -100)
  await p.waitForFunction(() => Number(document.querySelector('.fit-model canvas').dataset.zoom) > 1)
  await model.click({ button: 'right' })
  await at('.fit-model canvas[data-zoom="1.00"][data-yaw="' + initial + '"]').waitFor()
  await at('.fit-actions button:last-child').click()
  await at('.fit-large[open] select').selectOption('219')
  await at('.fit-large .fit-model[data-status=ready] canvas[data-body="219"]').waitFor()
  await p.keyboard.press('Escape')
  await at('.fit-large').waitFor({ state: 'detached' })
  await at('.best-weapons [data-slot="16"] button').click()
  await at('.fit-model[data-status=ready] canvas[data-weapon=ranged]').waitFor()
  await at('.fit-weapon').click()
  await at('.fit-model[data-status=ready] canvas[data-weapon=melee]').waitFor()
  const panelShoulder = at('.best-doll [data-best="280897"] .best-gear')
  await panelShoulder.hover()
  await at('.loot-tip-lines').waitFor()
  await panelShoulder.click()
  await at('.loot-tooltip').waitFor({ state: 'detached' })
  await at('.best-detail[data-selected="280897"] [data-drop="279028"]').click()
  await at('.loot-match [data-item="279028"]').waitFor()
  await at('.workspace-back').click()
  assert.equal(await panelShoulder.getAttribute('aria-pressed'), 'true')
  await at('.best-view button:last-child').click()
  await at('.best-row').waitFor()
  assert.equal(await p.locator('.best-table [data-best="280897"] [data-drop="279028"]').count(), 1)
  await at('.best-view button:first-child').click()
  await panelShoulder.waitFor()
  for (const width of [1640, 1300, 1024, 920, 641, 412, 320, 1500]) {
    await resize(width)
    assert.ok(await at('.best-doll').evaluate((doll) => {
      const slots = [...doll.querySelectorAll('.best-bank > div')].map((box) => box.getBoundingClientRect())
      const stage = doll.querySelector('.best-stage').getBoundingClientRect()
      return slots.every((slot) => slot.width > 0 && slot.right <= doll.getBoundingClientRect().right + 1 &&
        (slot.left >= stage.right || slot.right <= stage.left || slot.top >= stage.bottom))
    }), 'Equipment intersects portrait at ' + width)
  }
  await p.keyboard.press('Control+k')
  assert.ok(await focused('.best-search input'))
  await at('.best-search input').fill('#279028')
  const shoulder = at('[data-best="280897"] .best-gear')
  await shoulder.hover()
  await at('.loot-tip-lines').waitFor()
  assert.match(await at('.loot-tip-lines').innerText(), /335/)
  await p.keyboard.press('Escape')
  await at('.loot-tooltip').waitFor({ state: 'detached' })
  await at('[data-best="280897"] [data-drop="279028"]').click()
  await at('.loot-match [data-item="279028"]').waitFor()
  assert.equal(await at('.journal-search input').inputValue(), 'item:279028')
  await at('.workspace-back').click()
  assert.equal(await at('.best-search input').inputValue(), '#279028')
  await at('[data-best="280897"] .best-matches button').click()
  assert.equal(await at('.best-search input').inputValue(), '')
  assert.equal(await panelShoulder.getAttribute('aria-pressed'), 'true')
  assert.equal(await at('.best-detail').getAttribute('data-selected'), '280897')
  await at('.best-classes [data-class="1484"]').click()
  assert.equal(await p.locator('.best-switch [data-profile]').count(), 4)
  await at('.best-classes [data-class="1485"]').click()
  await at('[data-profile="hunter/survival"]').click()
  await at('.best-switch [role="group"]:last-child button:last-child').click()
  await at('.best-side select').selectOption('horde')
  await at('.best-search input').fill('#272105')
  await at('[data-best="272105"]').waitFor()
  assert.equal(await p.locator('[data-best="271955"]').count(), 0)
  await at('.best-search input').fill('')
  await at('.best-side select').selectOption('alliance')
  await at('.brand-home').click()
  await at('nav [data-page=best]').press('ArrowUp')
  assert.ok(await focused('nav [data-page=journal]'))
  await p.keyboard.press('Enter')
  await at('.journal-search input').waitFor()
  await verifyCorners('journal')
  await p.keyboard.press('Control+k')
  assert.ok(await focused('.journal-search input'))
  await verifyJournal(resize)
  await at('.workspace-back').click()
  await at('.home-library').click()
  await verifyCorners('fight list')
  for (const width of [1024, 900, 700, 412, 1500]) {
    await p.setViewportSize({ width, height: 920 })
    assert.deepEqual(await crowded(), [], 'Crowded rows in the fight list at ' + width)
  }
  const before = await p.locator('.fightRow').count()
  if (lang === 'en') assert.equal(await at('dialog h2').innerText(), 'Fights')
  await at('dialog .filters input').fill(await at('.fightRow.selected strong').innerText())
  assert.equal(await p.locator('.fightRow.selected').count(), 1)
  const stamp = (await at('.fightRow.selected time').innerText()).split(/\s+/).at(-1)
  await at('dialog .filters input').fill(stamp)
  const after = await p.locator('.fightRow').count()
  assert.ok(after > 0 && after < before)
  assert.equal(Number(await at('.chips .active small').innerText()), after)
  await at('.clear-library').click()
  assert.equal(await p.locator('.fightRow').count(), before)
  await p.keyboard.press('Escape')
  await at('.home-demo').click()
  await at('.record-tabs .supplies').click()
  await at('.record-tabs .supplies[aria-pressed=true]').waitFor()
  await at('.su-person').waitFor()
  await verifyCorners('supplies')
  await resize(320)
  await verifyCorners('narrow supplies')
  assert.ok(
    await at('.su-evidence').evaluate((el) => {
      const buttons = [...el.querySelectorAll('button')]
      return buttons.length === 3 && buttons.every((b) => b.offsetTop === buttons[0].offsetTop)
    }),
    'The three flask evidence filters should share a row on a narrow screen',
  )
  await resize(1500)
  await at('.record-tabs .supplies').press('Home')
  assert.ok(await focused('.record-tabs .damage'))
  await p.keyboard.press('Enter')
  await at('.raid-member').waitFor()
  await verifyCorners('summary')
  await verifyLabels(resize)
  await p.setViewportSize({ width: 1366, height: 700 })
  await at('.small-banner').waitFor()
  const inView = await p
    .locator('.raid-member')
    .evaluateAll((rows) => rows.filter((r) => r.getBoundingClientRect().bottom <= innerHeight).length)
  assert.ok(inView >= 6, 'Only ' + inView + ' members in view on a small laptop')
  await resize(1200)
  assert.ok(
    await at('.record-tabs').evaluate((el) => el.scrollWidth <= el.clientWidth + 1),
    'Report tabs cropped beside the encounter list',
  )
  await resize(1500)
  const rates = () =>
    p
      .locator('.raid-member strong')
      .evaluateAll((items) => items.map((x) => Number(x.innerText.replaceAll(',', ''))))
  const original = await rates()
  assert.ok(original[0] > original.at(-1))
  await at('[data-sort=rate]').click()
  assert.deepEqual(await rates(), [...original].reverse())
  await at('[data-sort=rate]').click()
  assert.deepEqual(await rates(), original)
  await at('.trend-seek').press('Home')
  await p.keyboard.press('Shift+ArrowRight')
  await p.keyboard.press('Enter')
  await at('.replay').waitFor()
  await verifyCorners('replay')
  assert.ok(Math.abs(Number(await at('.transport input').inputValue()) - 5) < 0.01)
  await verifyReplay(resize)
  await at('.summary-back').click()
  await at('.raid-member').waitFor()
  await p.waitForFunction(() => document.activeElement?.className === 'trend-seek')
  // With reduced motion a death opens paused. Esc puts the map tool away first, then goes back.
  await at('.loss-tick').press('Enter')
  await at('.replay').waitFor()
  assert.equal(await p.locator('.play svg.lucide-pause').count(), 0)
  await at('.replay .tool').click()
  await at('.replayTray').waitFor()
  await p.keyboard.press('Escape')
  await at('.replayTray').waitFor({ state: 'detached' })
  await p.keyboard.press('Escape')
  await at('.raid-member').waitFor()
  await p.waitForFunction(() => document.activeElement?.className === 'loss-tick')
  await at('nav [data-page=review]').click()
  await at('.co-nav').waitFor()
  await verifyCorners('review')
  await at('nav [data-page=analysis]').click()
  const group = p.locator('.is-group button').nth(1)
  await group.click()
  await verifyCorners('analysis')
  await at('.is-event').click()
  await at('.summary-back').click()
  assert.equal(await group.getAttribute('aria-pressed'), 'true')
  await p.keyboard.press('Control+k')
  await at('#fastsearch').waitFor()
  assert.ok(await focused('#fastsearch'))
  await at('#fastsearch').fill('116')
  const row = p.locator('.ftable button').nth(1)
  await row.click()
  const current = await row.getAttribute('title')
  await at('.eventCard .gold').click()
  await at('.summary-back').click()
  assert.equal(await at('#fastsearch').inputValue(), '116')
  assert.equal(await at('.ftable .chosen').getAttribute('title'), current)
  await at('.brand-home').click()
  await at('.home-page').waitFor()
  for (const width of [1299, 985, 984, 901, 768, 641, 640, 412, 360, 320]) await resize(width)
  await at('.rail-trigger').click()
  await at('#workspace-menu:popover-open').waitFor()
  await verifyCorners('narrow navigation')
  await p.keyboard.press('Escape')
  assert.ok(await at('#workspace-menu').isHidden())
  await at('.rail-trigger').click()
  await at('#workspace-menu .home-library').click()
  await at('dialog[open]').waitFor()
  assert.ok(await at('#workspace-menu').isHidden())
  await p.keyboard.press('Escape')
  await at('dialog[open]').waitFor({ state: 'hidden' })
  await at('nav [data-page=summary]').press('ArrowRight')
  assert.ok(await focused('nav [data-page=battle]'))
  await p.keyboard.press('Enter')
  await at('.replay').waitFor()
  await verifyCorners('narrow replay')
  assert.equal(await p.locator('.stage .replayAdvice').count(), 0)
  assert.ok(
    await at('.transport').evaluate((bar) => {
      const rect = bar.getBoundingClientRect()
      return [...bar.children].every(
        (item) => item.getBoundingClientRect().bottom <= rect.bottom + 1,
      )
    }),
    'Replay controls must fit above the mechanic note',
  )
  // A direct choice of overview resets Resume after exploring event search.
  await at('nav [data-page=summary]').click()
  await at('.raid-member').waitFor()
  await at('.brand-home').click()
  await resize(1500)
  console.log('PASS responsive navigation, chart keyboard, sorting, report and event return')
}

// A solid CSS background cannot represent a painted banner. Render it with transparent
// glyphs and sample the pixels below every text line, excluding a one-pixel margin.
async function measure(el, id) {
  await el.scrollIntoViewIfNeeded()
  await el.evaluate(async (e) => {
    await Promise.all([...e.querySelectorAll('img')].map((img) => img.decode()))
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))
  })
  const boxes = await el.evaluate((e) => {
    const out = [],
      rect = e.getBoundingClientRect()
    const walker = document.createTreeWalker(e, NodeFilter.SHOW_TEXT)
    while (walker.nextNode()) {
      const node = walker.currentNode,
        parent = node.parentElement
      if (!node.textContent.trim() || parent.closest('style,svg,script,option,select,.sr-only'))
        continue
      const c = getComputedStyle(parent)
      if (c.visibility !== 'visible' || !parent.offsetWidth) continue
      const range = document.createRange()
      range.selectNode(node)
      for (const r of range.getClientRects()) {
        if (r.bottom < rect.top || r.top > rect.bottom || r.width < 3 || r.height < 3) continue
        out.push({
          text: node.textContent.trim().slice(0, 32),
          fg: c.color,
          l: Math.round(r.left - rect.left),
          t: Math.round(r.top - rect.top),
          w: Math.round(r.width),
          h: Math.round(r.height),
          min: parseFloat(c.fontSize) >= (+c.fontWeight >= 700 ? 18.66 : 24) ? 3 : 4.5,
        })
      }
    }
    return out
  })
  const img = await el.screenshot({
    animations: 'disabled',
    style: '* { -webkit-text-fill-color:transparent!important; text-shadow:none!important; }',
  })
  const result = await p.evaluate(
    async ({ boxes, data }) => {
      const img = new Image()
      img.src = 'data:image/png;base64,' + data
      await img.decode()
      const canvas = document.createElement('canvas')
      canvas.width = img.width
      canvas.height = img.height
      const ctx = canvas.getContext('2d', { willReadFrequently: true })
      ctx.drawImage(img, 0, 0)
      const pix = ctx.getImageData(0, 0, img.width, img.height).data
      const lum = Array.from({ length: 256 }, (_, v) =>
        (v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4,
      )
      const l = (v, i) => 0.2126 * lum[v[i]] + 0.7152 * lum[v[i + 1]] + 0.0722 * lum[v[i + 2]]
      for (const box of boxes) {
        ctx.fillStyle = box.fg
        ctx.fillRect(0, 0, 1, 1)
        const f = l(ctx.getImageData(0, 0, 1, 1).data, 0)
        let values = []
        for (let y = Math.max(0, box.t + 1); y < Math.min(img.height, box.t + box.h - 1); y++)
          for (let x = Math.max(0, box.l + 1); x < Math.min(img.width, box.l + box.w - 1); x++) {
            const b = l(pix, 4 * (y * img.width + x))
            values.push((Math.max(f, b) + 0.05) / (Math.min(f, b) + 0.05))
          }
        if (!values.length) continue
        values.sort((a, b) => a - b)
        box.low = +values[0].toFixed(2)
        box.p5 = +values[Math.floor(values.length * 0.05)].toFixed(2)
        box.mean = +values[Math.floor(values.length * 0.5)].toFixed(2)
      }
      return boxes
    },
    { boxes, data: img.toString('base64') },
  )
  assert.ok(result.length > 0, id + ' has no visible text')
  measures.push(...result.map((r) => ({ id, ...r })))
}
try {
  await p.goto(url.href, { timeout: 45000 })
  assert.equal(await p.locator('html').getAttribute('data-art-profile'), 'full')
  await at('.home-page').waitFor()
  if (!dark) await at('.theme-btn').click()
  await at('.lang-btn').selectOption(lang)
  await p.waitForFunction(
    ({ lang, theme }) =>
      document.documentElement.lang === lang && document.documentElement.dataset.theme === theme,
    { lang, theme: dark ? 'dark' : 'light' },
  )
  if (!process.argv[2]) await verifyNight()
  await verifyWorkspace()
  const widths = [1500, 1024, 768, 412]
  await at('.home-expand').click()
  const tiles = p.locator('.home-tile')
  assert.equal(await tiles.count(), 32)
  for (const width of widths) {
    await p.setViewportSize({ width, height: 960 })
    await p.mouse.move(0, 0)
    await measure(at('.home-current'), width + '-resume')
    for (let i = 0; i < 32; i++) {
      const el = tiles.nth(i)
      const title = await el.getAttribute('data-zone')
      await measure(el, width + '-home-' + title)
    }
    // The wide layout keeps the recent fights in the side menu.
    const cut = await p
      .locator('.home-page .home-recent-name :is(strong, small span)')
      .evaluateAll((all) => all.filter((el) => el.scrollWidth > el.clientWidth).map((el) => el.innerText))
    assert.deepEqual(cut, [], 'Names cut in the recent fights at ' + width)
    assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1))
  }
  const lowContrast = measures.filter((row) => !Number.isFinite(row.low) || row.low < row.min)
  console.log('Home', measures.length, 'text lines. Below threshold', lowContrast.length)
  assert.equal(
    lowContrast.length,
    0,
    JSON.stringify(lowContrast.map((m) => [m.id, m.text, m.low, m.min]).slice(0, 25)),
  )
  await at('.home-resume').click()
  await at('.raid-member').waitFor()
  for (const width of widths) {
    await p.setViewportSize({ width, height: 960 })
    await measure(at('.raid-banner'), width + '-summary')
    await at('.raid-switch').click()
    const cards = p.locator('.zone-card')
    assert.equal(await cards.count(), 3)
    for (let i = 0; i < 3; i++) {
      const card = cards.nth(i)
      assert.equal(await card.locator('.instance-paint').getAttribute('data-art'), 'original')
      await measure(card, width + '-menu-' + i)
    }
    await p.keyboard.press('Escape')
    assert.equal(await at('.raid-switch').getAttribute('aria-expanded'), 'false')
  }
  await p.locator('header nav [data-page=journal]').click()
  const zones = p.locator('.journal-zone')
  await zones.first().waitFor()
  assert.equal(await zones.count(), 32)
  for (const width of widths) {
    await p.setViewportSize({ width, height: 960 })
    let extended = 0,
      bosses = 0
    for (let i = 0; i < 32; i++) {
      const zone = zones.nth(i)
      await zone.click()
      const title = await zone.locator('span').innerText()
      assert.equal(await at('.journal-cover h2').innerText(), title)
      const raw = await zone.locator('img').evaluate(async (img) => {
        await img.decode()
        return img.naturalWidth
      })
      assert.ok([512, 1024, 1600].includes(raw), title)
      await p.waitForFunction((raw) => {
        const img = document.querySelector('.journal-cover .instance-paint')
        if (!img?.complete || img.clientWidth < 1) return false
        const wide = img.clientWidth > raw && raw <= 1024
        return (
          img.dataset.art === (wide ? 'extended' : 'original') &&
          img.naturalWidth === (wide ? 2172 : raw)
        )
      }, raw)
      if ((await at('.journal-cover .instance-paint').getAttribute('data-art')) === 'extended')
        extended++
      const count = await p.locator('.journal-boss').count()
      assert.equal(count, Number(await zone.locator('small').textContent()), title)
      bosses += count
      await p
        .locator('.journal-boss img')
        .evaluateAll((imgs) => Promise.all(imgs.map((img) => img.decode())))
      assert.ok(
        await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1),
        title + ' page overflow at ' + width,
      )
      await measure(at('.journal-cover'), width + '-' + title)
    }
    assert.equal(bosses, 267)
    if (width === 1500) assert.equal(extended, 21)
    if (width === 412) assert.equal(extended, 0)
    console.log({ width, bosses, extended })
  }
  // The same evening twice, ten days apart: the later wipe has attempts before it.
  const evening = exampleBattle()
  const pulls = [...evening.matchAll(/ (\d\d:\d\d):.+ENCOUNTER_START,3487,/g)].map((m) => m[1])
  await at('input[type=file]').setInputFiles({
    name: 'two-evenings.txt',
    mimeType: 'text/plain',
    buffer: Buffer.from(evening + evening.replace(/^01\/0/gm, '01/1')),
  })
  await at('nav [data-page=summary][aria-current=page]').waitFor()
  await at('.pullPicker select').selectOption({ index: 0 })
  await at('.raid-result.wipe').waitFor()
  assert.equal(await p.locator('.pull-compare').count(), 0)
  await at('.pullPicker select').selectOption({ index: 2 })
  for (const width of widths) {
    await p.setViewportSize({ width, height: 960 })
    await at('nav [data-page=summary]').click()
    await measure(at('.raid-banner'), width + '-wipe')
    await at('nav [data-page=review]').click()
    await measure(at('.raid-banner'), width + '-review')
    assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1))
    await at('.pull-compare').click()
    const times = await p.locator('.at-intro time').allInnerTexts()
    assert.ok(times[0].includes('01-13 ' + pulls[0]))
    assert.ok(times[1].includes('01-03 ' + pulls[1]))
  }
  // Sonya's demo wipe fills her whole page and ends with nine deaths behind one marker.
  await p.setViewportSize({ width: 1500, height: 960 })
  await p.locator('.home-recent-row').nth(3).click()
  await at('nav [data-page=summary]').click()
  await at('.sy-desk').waitFor()
  const figures = await p.locator('.sy-tabs b').allInnerTexts()
  assert.equal(figures.length, 5)
  assert.ok(figures.every((v) => /[1-9]/.test(v)), figures.join(' | '))
  const crowd = at('.loss-tick.is-crowd')
  assert.equal(await crowd.innerText(), '9')
  await crowd.press('Enter')
  const names = p.locator('.death-list button')
  assert.equal(await names.count(), 9)
  assert.ok(await names.first().evaluate((el) => el === document.activeElement))
  await p.keyboard.press('Escape')
  await at('.death-list').waitFor({ state: 'detached' })
  const marked = () => p.waitForFunction(() => document.activeElement?.matches('.is-crowd'))
  await marked()
  await crowd.press('Enter')
  await names.nth(1).click()
  await at('.replay').waitFor()
  assert.ok(await at('.pin.death.is-crowd').isVisible())
  await p.keyboard.press('Escape')
  await marked()
  for (const width of widths) {
    await p.setViewportSize({ width, height: 960 })
    for (const panel of ['adds', 'control', 'orbs', 'move', 'tank']) {
      await at('[data-sy=' + panel + ']').click()
      await at('[data-sy-view=' + panel + ']').waitFor()
      assert.ok(
        await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1),
        panel + ' overflow at ' + width,
      )
    }
    await at('[data-sy=tank]').click()
  }
  assert.deepEqual(errors, [])
  const failures = measures.filter((box) => !Number.isFinite(box.low) || box.low < box.min)
  assert.equal(failures.length, 0, JSON.stringify(failures.slice(0, 8), null, 2))
  console.log(
    'PASS',
    lang,
    dark ? 'dark' : 'light',
    measures.length,
    'banner text lines across',
    widths.length,
    'viewport widths',
  )
} finally {
  await browser.close()
}
