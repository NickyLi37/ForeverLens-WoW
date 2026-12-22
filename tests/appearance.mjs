// Run after npm run build. Uses only the synthetic offline report and a fresh browser context.
import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
import { access } from 'node:fs/promises'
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
p.on('pageerror', (e) => errors.push(e.message))
await p.route(/^https?:/, (route) => {
  errors.push(route.request().url().split('?')[0])
  return route.abort()
})
const at = (s) => p.locator(s).first()

// Check the actual rendered corners, including compact controls nested in cards.
// Timeline points and map markers are intentionally round.
async function verifyCorners(view) {
  const issues = await p.evaluate(() => {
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
  assert.equal(await item.locator('.loot-id').innerText(), '#278427')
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
  assert.ok(await at('.loot-foot').isVisible())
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
  const slots = p.locator('.lo-doll .lo-slot[title]')
  assert.ok(await slots.count())
  assert.ok(
    await slots.evaluateAll((items) =>
      items.every(
        (el) => el.title.startsWith(el.querySelector('b').innerText) && /#\d+/.test(el.title),
      ),
    ),
    'Gear tooltips must preserve the displayed item name and ID',
  )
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
  await at('.record-tabs .damage').click()
  await verifyAssistant()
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
    assert.equal(await nav.locator('button').count(), 5)
    assert.ok(
      await nav.evaluate((el) => el.scrollWidth <= el.clientWidth + 1),
      'Navigation cropped at ' + width,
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
  await at('nav [data-page=summary]').press('ArrowDown')
  assert.ok(await focused('nav [data-page=battle]'))
  await at('nav [data-page=battle]').press('End')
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
  await at('.home-supplies').click()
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
