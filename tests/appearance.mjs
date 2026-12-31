// Run after npm run build. Uses only the synthetic offline report and a fresh browser context.
import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
import { access, readFile, rename } from 'node:fs/promises'
import { pathToFileURL } from 'node:url'
import { PNG } from 'pngjs'
import { exampleBattle } from '../demo.mjs'
import { fallenLog, lastStandLog, laterLog, loneLog, nightLog, raidLog, resetLog, volleyLog } from './fixture.ts'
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
// Timeline points, map markers and the chips of a filter are intentionally round.
async function verifyCorners(view, page = p) {
  const issues = await page.evaluate(() => {
    const bad = []
    for (const el of document.querySelectorAll('body *')) {
      if (!(el instanceof HTMLElement) || el.closest('.pr-points, .fl-filter')) continue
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
  // A switch gets its look from one sheet and its place from the page. It keeps off the control above it.
  const close = await page.evaluate(() =>
    [...document.querySelectorAll(':is(label, button, input, select, .fl-switch, .fl-filter) + .fl-switch')]
      .filter((el) => {
        const [box, above] = [el, el.previousElementSibling].map((x) => x.getBoundingClientRect())
        return box.width && above.width && above.left < box.right && above.right > box.left && Math.abs(box.top - above.bottom) < 4
      })
      .map((el) => el.innerText.trim()))
  assert.deepEqual(close, [], view + ' has a switch without a gap above it')
}

// An open preview shows the file that is copied and saved: 1200 units wide at double density.
async function verifyPicture(page, name, copied) {
  const bar = page.locator('.picture-bar')
  const said = bar.getByRole('status')
  const image = page.locator('.picture-view img')
  await image.waitFor()
  const [width, height] = await image.evaluate((el) => [el.naturalWidth, el.naturalHeight])
  assert.equal(width, 2400)
  // Capture the picture in this disposable page, without touching the OS clipboard.
  await page.evaluate(() => {
    delete window.picture
    navigator.clipboard.write = async ([item]) => {
      if (window.picture) throw Error('Clipboard blocked')
      const { width, height } = await createImageBitmap(await item.getType('image/png'))
      window.picture = [item.types.join(), width, height]
    }
  })
  await bar.getByRole('button', { name: '复制图片' }).click()
  await said.getByText(copied, { exact: true }).waitFor()
  assert.deepEqual(await page.evaluate(() => window.picture), ['image/png', width, height])
  // Where a picture cannot be copied, one line says so and it is saved instead.
  for (const button of ['存为 PNG', '复制图片']) {
    const [file] = await Promise.all([
      page.waitForEvent('download'),
      bar.getByRole('button', { name: button }).click(),
    ])
    assert.equal(file.suggestedFilename(), name)
    const png = PNG.sync.read(await readFile(await file.path()))
    assert.deepEqual([png.width, png.height], [width, height])
    // Drawn from edge to edge: the corners have the colour of the page, the middle does not.
    const pixel = (x, y) => [...png.data.subarray(4 * (y * width + x), 4 * (y * width + x) + 4)].join()
    const ground = await page.evaluate(() => {
      const probe = document.querySelector('.app').appendChild(document.createElement('i'))
      probe.style.color = 'var(--ground)'
      const [r, g, b] = getComputedStyle(probe).color.match(/\d+/g)
      probe.remove()
      return [r, g, b, 255].join()
    })
    for (const x of [0, width - 1]) for (const y of [0, height - 1]) assert.equal(pixel(x, y), ground)
    const colours = new Set(Array.from({ length: height }, (_, y) => pixel(width >> 1, y)))
    assert.ok(colours.size > 5, 'Colours: ' + colours.size)
  }
  await said.getByText('这里不能复制图片，改为保存。', { exact: true }).waitFor()
}

// The Taiwanese client has names of its own, and only a whole name is found among them. Inside a
// longer line it has to read as it does by itself.
async function verifyNames() {
  const unlike = (selector, name, attribute) =>
    p.locator(selector).evaluateAll(
      (all, [name, attribute]) =>
        all
          .map((el) => [el.querySelector(name).innerText, el.getAttribute(attribute)])
          .filter(([name, line]) => !line.startsWith(name + ' · ')),
      [name, attribute],
    )
  assert.deepEqual(await unlike('.home-tile', '.home-title', 'aria-label'), [])
  assert.deepEqual(await unlike('.home-recent-row', 'strong', 'title'), [])
  const [, recent] = (await at('.home-recent-row').getAttribute('title')).split(' · ')
  assert.equal(recent, await at('.home-recent-name small span').innerText())
  const raid = at('.home-poster:has([data-zone="深穴"])')
  const zone = await raid.locator('.home-title').innerText()
  for (const slot of await raid.locator('.home-boss-track button').all()) {
    await slot.focus()
    const [name, place] = await raid.locator('.home-boss-hint :is(strong, small)').allInnerTexts()
    assert.ok((await slot.getAttribute('aria-label')).startsWith(name + ' · '), name)
    assert.ok(place.startsWith(zone + ' · '), place)
  }
  await at('.home-search').click()
  await at('.home-finder input').fill('#3488')
  assert.equal(await at('.home-hit small').innerText(), zone + ' · #3488')
  await p.keyboard.press('Escape')
  await at('.home-finder').waitFor({ state: 'detached' })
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
      onAnswer: () => () => {},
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

/** Heads, members and figures are whole at every width, and a short list leaves the wheel to the page. */
async function verifyMana(resize) {
  await at('.resource-switch .mana').click()
  await at('.mana-member .line').waitFor({ state: 'attached' })
  for (const width of [1440, 1180, 1100, 1040, 900, 390]) {
    await resize(width)
    const cut = await p
      .locator('.mana-team :is(th, td), .mana-team .rs-person span, .mana-member :is(thead th, td)')
      .evaluateAll((cells) =>
        cells.filter((c) => c.scrollWidth > c.clientWidth + 1).map((c) => c.innerText.trim()),
      )
    assert.deepEqual(cut, [], 'Cut texts on the mana page at ' + width)
  }
  await p.setViewportSize({ width: 1440, height: 700 })
  await verifyCorners('mana')
  await at('.mana-team tbody tr').hover()
  const start = await p.evaluate(() => scrollY)
  await p.mouse.wheel(0, 120)
  await p.waitForFunction((y) => scrollY > y, start)
  await p.evaluate(() => scrollTo(0, 0))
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
    if (key === 'heal') {
      const rows = await p.locator('.raid-member').evaluateAll((list) =>
        list.map((row) =>
          [2, 3].map((i) => Number(row.children[i].textContent.replaceAll(',', ''))),
        ),
      )
      const sums = rows.map(([healing, shields]) => healing + shields)
      assert.ok(rows.some(([, shields]) => shields > 0), 'The demo should show shields')
      assert.deepEqual(sums, sums.toSorted((a, b) => b - a), 'Healing is ranked with shields')
      assert.equal(await at('.raid-label [aria-sort] button').getAttribute('data-sort'), 'share')
      await resize(412)
      for (const i of [2, 3]) assert.ok(await at('.raid-member').locator('> *').nth(i).isVisible())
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

// A mark on a timeline is thin. What can be clicked around it is not.
async function verifyReach(selector) {
  await at(selector).scrollIntoViewIfNeeded()
  assert.ok(
    await at(selector).evaluate((el) => {
      const { left, top, width, height } = el.getBoundingClientRect()
      const hit = (dx, dy) => document.elementFromPoint(left + width / 2 + dx, top + height / 2 + dy) === el
      return hit(-11, 0) && hit(11, 0) && hit(0, -11) && hit(0, 11)
    }),
    selector,
  )
}

// The head of a fight and the page below it.
async function verifyFight() {
  const strip = at('.record-tabs')
  const tabs = strip.locator('[role=tab]')
  const top = (el) => el.evaluate((e) => e.getBoundingClientRect().top)
  const rows = p.locator('.raid-member')
  // The table gets at least half of the window.
  for (const [width, height] of [[1440, 900], [1366, 700], [1040, 720]]) {
    await p.setViewportSize({ width, height })
    assert.ok((await top(rows.first())) <= height / 2, 'The table starts late at ' + width)
  }
  // No tab moves the strip, neither at the top of the page nor further down.
  for (const y of [0, 110])
    for (let i = 0; i < (await tabs.count()); i++) {
      await at('.record-tabs .damage').click()
      await p.evaluate((y) => scrollTo(0, y), y)
      const before = await top(strip)
      await tabs.nth(i).click()
      await p.waitForTimeout(60)
      assert.equal(await top(strip), before, (await tabs.nth(i).innerText()) + ' moved the tabs')
    }
  await at('.record-tabs .damage').click()
  await p.evaluate(() => scrollTo(0, 0))
  // A real table: every column and every row has a head, and the sorted one says so.
  assert.deepEqual(
    await at('.raid-table table').evaluate((t) => [
      t.tHead.querySelectorAll('th[scope=col]').length,
      t.tBodies[0].rows[0].cells.length,
      t.querySelectorAll('tbody th[scope=row]').length,
      [...t.querySelectorAll('th[aria-sort]')].map((th) => th.ariaSort),
    ]),
    [6, 6, 10, ['descending']],
  )
  // What to watch folds away and stays folded on the next pull.
  const card = at('.guide-card')
  await card.locator('.fold').click()
  assert.equal(await card.locator('li').count(), 0)
  const picker = at('.pullPicker select')
  const kill = await picker.inputValue()
  const note = at('.wipe-note')
  assert.equal(await note.count(), 0, 'A kill has no conclusion')
  await at('.pull-pager button').click()
  await at('.raid-result.wipe').waitFor()
  assert.equal(await card.locator('li').count(), 0)
  // A wipe says first what it died to. The ranking stays on the first screen of a laptop.
  for (const [width, height, seen] of [[1366, 700, 3], [1440, 900, 7]]) {
    await p.setViewportSize({ width, height })
    assert.ok((await note.boundingBox()).height < 84, 'The conclusion takes more than its lines')
    const shown = await rows.evaluateAll((all) =>
      all.filter((r) => r.getBoundingClientRect().bottom <= innerHeight).length)
    assert.ok(shown >= seen, shown + ' members in view below the conclusion at ' + width)
  }
  assert.match(await note.locator('h2').innerText(), /\d\d:\d\d/)
  const killer = await note.locator('h2').evaluate((h) => h.lastElementChild.lastChild.textContent)
  await note.locator('button').first().click()
  await at('.record-tabs .death[aria-selected=true]').waitFor()
  await at('.record-tabs .damage').click()
  await note.locator('button').nth(1).click()
  await at('nav [data-page=review][aria-current=page]').waitFor()
  // The review names the same cause.
  assert.ok((await at('.rv-lead h2').innerText()).includes(killer), killer)
  await at('nav [data-page=summary]').click()
  await p.setViewportSize({ width: 1040, height: 720 })
  await card.locator('.fold').click()
  assert.ok(await card.locator('li').count())
  // The boss strip marks the open boss and tells the others apart by more than colour.
  assert.equal(await p.locator('.boss-pick[aria-current=true]').count(), 1)
  const open = await at('.boss-pick[aria-current=true]').getAttribute('title')
  assert.ok(open.startsWith((await at('.fight-title h1').innerText()) + ' · '), open)
  assert.equal(await p.locator('.boss-pick:not(.state-untried) .boss-state').count(), 8)
  await picker.selectOption(kill)
  await at('.raid-result.kill').waitFor()
  // The member page: a switch for its own figures and links away from it. No mana, no link to it.
  for (const [who, links] of [['祈风', 5], ['北辰', 4]]) {
    await rows.filter({ hasText: who }).click()
    assert.equal(await p.locator('.pr-jumps button').count(), links, who)
    assert.equal(await p.locator('.pr-measures button').count(), 5)
    await at('.pr-action').click()
  }
  // A list with nothing left to scroll lets the wheel move the page.
  await rows.first().click()
  await at('.pr-table').hover()
  const from = await p.evaluate(() => scrollY)
  await p.mouse.wheel(0, 90)
  await p.waitForFunction((from) => scrollY > from, from)
  await at('.pr-action').click()
  // The open section of the review outlasts the pull as well.
  await at('nav [data-page=review]').click()
  // The list names the kind of every finding in full.
  const cut = (all) => all.filter((e) => e.scrollWidth > e.clientWidth).map((e) => e.innerText)
  await at('.rv-event').waitFor()
  assert.deepEqual(await p.locator('.rv-event > span:first-child small').evaluateAll(cut), [])
  const plan = p.locator('.co-nav button').last()
  await plan.click()
  await at('.pull-pager button').click()
  await at('.raid-result.wipe').waitFor()
  assert.equal(await plan.getAttribute('aria-pressed'), 'true')
  await p.locator('.co-nav button').first().click()
  // The list ends with the window. When what stands above it takes more room, the chosen row stays in sight.
  const list = at('.rv-list')
  const low = await list.evaluate((el) => {
    const end = el.getBoundingClientRect().bottom
    return [...el.querySelectorAll('.rv-event')].findLastIndex((row) => row.getBoundingClientRect().bottom <= end)
  })
  await p.locator('.rv-event').nth(low).click()
  const tall = await list.evaluate((el) => el.clientHeight)
  await at('.rv-top').evaluate((el) => { el.style.paddingBottom = '160px' })
  await p.waitForFunction((tall) => document.querySelector('.rv-list').clientHeight < tall, tall)
  assert.ok(await list.evaluate((el) => {
    const [box, spot] = [el, el.querySelector('[aria-pressed=true]')].map((e) => e.getBoundingClientRect())
    return spot.top >= box.top - 1 && spot.bottom <= box.bottom + 1
  }), 'The chosen row fell out of the list')
  await at('.rv-top').evaluate((el) => { el.style.paddingBottom = '' })
  await p.locator('.pull-pager button').last().click()
  await at('.raid-result.kill').waitFor()
  // From the curve of a member's mana to where it came from. Rage has no such page.
  await at('nav [data-page=analysis]').click()
  await p.locator('.is-modes button').last().click()
  const source = at('.is-chart-title button')
  await p.locator('.is-data').filter({ hasText: '北辰' }).click()
  assert.equal(await source.count(), 0)
  await p.locator('.is-data').filter({ hasText: '祈风' }).click()
  await source.click()
  await at('.record-tabs .supplies[aria-selected=true]').waitFor()
  assert.match(await at('#report-page').innerText(), /祈风/)
  await at('.record-tabs .damage').click()
  await at('nav [data-page=battle]').click()
  await verifyReach('.pin.start')
  await at('nav [data-page=summary]').click()
}

// Hidden names change the words of a page and nothing else. Only a search for one of them ends.
async function verifyHiddenNames() {
  const eye = at('.square:has(.lucide-eye, .lucide-eye-off)')
  const names = (await p.locator('.raider b').allTextContents()).map((name) => name.split('-')[0])
  assert.equal(names.length, 10)
  const hide = async () => {
    await eye.click()
    const page = await at('.app').evaluate((el) => el.outerHTML)
    assert.deepEqual(names.filter((name) => page.includes(name)), [])
  }
  const search = at('.roster-search input')
  for (const [text, left] of [['Priest', 'Priest'], ['铃兰', '']]) {
    await search.fill(text)
    assert.equal(await p.locator('.raid-member').count(), 1)
    await hide()
    assert.equal(await search.inputValue(), left)
    await eye.click()
  }
  for (const [page, item, field] of [
    ['.record-tabs .enemies', '.rs-expand summary'],
    ['.record-tabs .aura', '.fl-effect-list button', '.fl-look input'],
    ['.record-tabs .supplies', '.su-choose', '.su-search input'],
    ['.record-tabs .dispel', '.pr-logrow[aria-pressed]', '.pr-search input'],
    ['.record-tabs .loadout', '.lo-row'],
    ['nav [data-page=analysis]', '.is-data', '.is-searchbox input'],
  ]) {
    await at(page).click()
    const row = p.locator(item).nth(1)
    const open = () => row.evaluate((el) => el.closest('details')?.open ?? el.ariaPressed === 'true')
    await row.click()
    assert.ok(await open(), page)
    await hide()
    assert.ok(await open(), 'Hiding names closed what was open on ' + page)
    await eye.click()
    if (!field) continue
    await at(field).fill('祈风')
    await hide()
    assert.equal(await at(field).inputValue(), '', page)
    await eye.click()
  }
  await at('nav [data-page=summary]').click()
  // Files leave names out again as well.
  await at('.record-tabs .supplies').click()
  const keep = at('.keep-names input')
  await keep.check()
  await hide()
  await eye.click()
  assert.equal(await keep.isChecked(), false)
  await at('.record-tabs .damage').click()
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
  const boss = (id) => page.locator(`.nt-boss[data-encounter="${id}"]`)
  const columns = (id) => boss(id).locator('.nt-pulls button')
  const blocks = page.locator('.nt-block')
  const focused = (locator) => locator.evaluate((el) => el === document.activeElement)
  const texts = async (s) =>
    (await page.locator(s).allInnerTexts()).map((text) => text.replace(/\s+/g, ''))
  const settle = () =>
    page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))))
  const load = async (name, text) => {
    const buffer = Buffer.from(text)
    await at('input[type=file]').setInputFiles({ name, mimeType: 'text/plain', buffer })
    await at('.message').click()
    await at('nav [data-page=night]').click()
  }
  // Walk from the middle of each control to its edges, which can lie outside its box. The pulls
  // are marks of a chart and as narrow as the time they took.
  const smallTargets = () =>
    page.evaluate(() => {
      const bad = []
      for (const el of document.querySelectorAll('.nt :is(button, summary, select, label)')) {
        if (el.closest('.nt-lane, .nt-pulls')) continue
        el.scrollIntoView({ block: 'center' })
        const { left, top, width, height } = el.getBoundingClientRect()
        const reach = (dx, dy) => {
          let n = 0
          while (
            n < 24 &&
            el.contains(document.elementFromPoint(left + width / 2 + dx * n, top + height / 2 + dy * n))
          )
            n += 0.5
          return n
        }
        const size = [reach(-1, 0) + reach(1, 0), reach(0, -1) + reach(0, 1)]
        if (width && Math.min(...size) < 24) bad.push([el.innerText || el.className, ...size])
      }
      return bad
    })
  const saved = async (press) => {
    const [file] = await Promise.all([page.waitForEvent('download'), press()])
    return [file.suggestedFilename(), await file.path()]
  }
  await page.goto(url.href, { timeout: 45000 })
  await at('.home-page').waitFor()
  assert.equal(await at('nav [data-page=night]').getAttribute('title'), '今日总结')
  await at('nav [data-page=night]').click()
  assert.equal(await at('.nt-head em').innerText(), '演示')
  assert.equal(await rows.count(), 14)
  assert.equal(await page.locator('.nt-switch').count(), 0)

  // The figures of each raid stand alone. The one with the most kills comes first.
  const figure = (key) => at(`.nt-figures [data-figure=${key}]`)
  const people = page.locator('.nt-person')
  const raids = at('.nt-group select')
  assert.deepEqual(await raids.locator('option').allInnerTexts(), [
    '奥妮克希亚的巢穴 · 40 人', '海加尔峰 · 20 人', '深穴 · 10 人',
  ])
  assert.equal(await raids.inputValue(), '2')
  assert.match(await figure('uses').innerText(), /战前覆盖 · 合剂 \d+% · 药剂 \d+% · 食物 \d+%/)
  assert.equal(await page.locator('#nt-members').count(), 0)
  await figure('uses').click()
  const panel = at('#nt-members')
  assert.ok(await focused(panel))
  assert.equal(await figure('uses').getAttribute('aria-pressed'), 'true')
  assert.deepEqual([await people.count(), await page.locator('.nt-prep').count()], [10, 10])
  assert.equal(await page.locator('.nt-members .nt-fold[open]').count(), 1)
  const head = (name) => page.getByRole('columnheader', { name })
  for (const width of [375, 1280]) {
    await page.setViewportSize({ width, height: 800 })
    const { x, width: wide } = await head('场均').boundingBox()
    await at('.nt-used').click()
    assert.equal(await page.locator('.nt-unfolded').count(), 1)
    // The unfolded line spans columns that a phone hides. They must not come back empty.
    const now = await head('场均').boundingBox()
    assert.deepEqual([now.x, now.width], [x, wide])
    assert.deepEqual(await smallTargets(), [], 'Small targets at ' + width)
    await at('.nt-used').click()
    assert.equal(await page.locator('.nt-unfolded').count(), 0)
  }
  // Another raid changes the table and leaves the focus where it is.
  await raids.focus()
  await raids.selectOption('1')
  assert.equal(await people.count(), 20)
  assert.ok(await focused(raids))
  await page.getByRole('button', { name: /^全部场次 \(6\)$/ }).click()
  assert.equal(await at('#nt-totals').innerText(), '全部首领战统计')
  assert.equal(await at('#nt-members-title').innerText(), '全部首领战统计 · 成员')
  assert.match(await figure('damage').innerText(), /^全部场次总伤害/)
  await at('.nt-rules button').click()
  assert.match(await at('.nt-rules [role=note]').innerText(), /不含小怪和已排除的重置/)
  await page.keyboard.press('Escape')
  assert.equal(await page.locator('.nt-rules [role=note]').count(), 0)
  await at('.nt-members .nt-close').click()
  assert.equal(await page.locator('#nt-members').count(), 0)
  assert.ok(await focused(at('.nt-more')))

  // A second download of a file has a space in its name.
  await load('evening (2).txt', nightLog())
  await at('.nt-switch').waitFor()
  assert.equal(await page.getByRole('region', { name: '深穴' }).count(), 1)
  assert.equal(await page.locator('.nt-head em').count(), 0)
  assert.equal(await at('.nt-head h1').innerText(), '1 月 7 日 周三')
  assert.deepEqual(await texts('.nt-head dt'), ['击杀首领', '开怪', '全程'])
  assert.deepEqual(await texts('.nt-head dd'), ['7/10', '27次', '3小时6分'])
  assert.deepEqual(await texts('.nt-parts li'), [
    '首领战1小时43分55%', '小怪19分钟10%', '脱战1小时4分35%',
  ])
  assert.deepEqual(await texts('.nt-key li'), ['击杀', '未击杀', '小怪'])
  assert.deepEqual(
    await page.locator('.nt-pulls').evaluateAll((list) => list.map((el) => el.childElementCount)),
    [1, 1, 2, 3, 2, 1, 3, 14],
  )
  assert.equal(await page.locator('.nt-pulls [data-result=kill] svg').count(), 7)
  assert.deepEqual(await texts('.nt-boss[data-encounter="3490"] td'), [
    '未击杀', '14次', '3.2%', '暗影之池4/8', '112', '1:00:11',
  ])
  assert.deepEqual(await texts('.nt-boss[data-encounter="3491"] td'), [
    '击杀', '1次', '—', '—', '0', '02:52',
  ])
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
  assert.deepEqual(await texts('.nt-causes li'), [
    '暗影之池无自救4256', '暗影打击无自救1428', '渡鸦印记无自救1428',
    '狂暴巨浪无自救1016', '紫水晶爆发无自救1016', '其他无自救1117',
  ])

  // Tab reaches the lane once, the arrows go through its pulls, and each one says what it was.
  const tip = page.locator('.nt-tip')
  const stops = (list) => list.evaluateAll((all) => all.flatMap((b, i) => (b.tabIndex ? [] : i)))
  assert.equal(await blocks.count(), 27)
  assert.deepEqual(await stops(blocks), [26])
  await blocks.last().focus()
  await page.keyboard.press('ArrowLeft')
  assert.ok(await focused(blocks.nth(25)))
  assert.equal(
    await tip.innerText(),
    '索尼娅·暗影之谷 · 第 13 次 · 未击杀 · 06:07 · 首领最低 9.6%（06:06，75% 以后）',
  )
  assert.equal(await tip.innerText(), await blocks.nth(25).getAttribute('aria-label'))
  await page.keyboard.press('Escape')
  assert.equal(await tip.count(), 0)
  await page.keyboard.press('Home')
  assert.match(await tip.innerText(), /^奥妮克希亚 · 第 1 次 · 击杀 · 03:24$/)
  await page.keyboard.press('Tab')
  assert.equal(await page.locator('.nt-lane :focus').count(), 0)
  assert.equal(await tip.count(), 0)
  // A short pull is narrow. The pointer need not hit it exactly.
  const beside = async (block) => {
    await block.scrollIntoViewIfNeeded()
    const { x, y, width, height } = await block.boundingBox()
    return [x + width + 3, y + height / 2]
  }
  await page.mouse.move(...(await beside(blocks.first())))
  assert.match(await tip.innerText(), /^奥妮克希亚 · 第 1 次/)

  // A column opens its pull, the blank rest of the line the last one, and so does the lane. The
  // way back leads to the same place and to whatever opened the pull. It is still there after a
  // jump into the replay, which has a way back of its own.
  const line = boss(3490)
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
  const member = async () => {
    await at('.raid-member').click()
    await at('.pr-kpis').waitFor()
  }
  const table = (pull) => columns(3490).nth(pull - 1)
  const lane = (pull) => blocks.nth(12 + pull)
  for (const [open, pull, leave, from] of [
    [() => columns(3490).nth(4).click(), 5, () => back.click(), table],
    [() => line.click({ position: { x: width - 110, y: height / 2 } }), 14, () => member().then(() => back.click()), table],
    [() => columns(3490).nth(4).press('Enter'), 5, () => replay().then(() => back.press('Enter')), table],
    [() => columns(3490).nth(4).click(), 5, () => at('nav [data-page=night]').click(), table],
    [() => lane(9).click(), 9, () => back.click(), lane],
    [() => beside(lane(1)).then((point) => page.mouse.click(...point)), 1, () => back.click(), lane],
  ]) {
    await (from === lane ? blocks.first() : line).scrollIntoViewIfNeeded()
    const place = await page.evaluate(() => scrollY)
    assert.ok(place > 0 || from === lane)
    await open()
    // The team, whatever tab or member the fight before was left on.
    await at('.record-tabs .damage[aria-selected=true]').waitFor()
    await at('.raid-member').waitFor()
    assert.ok((await at('.pullPicker').innerText()).includes(pull + ' / 14'))
    assert.equal(await page.evaluate(() => scrollY), 0)
    assert.equal(await back.innerText(), '返回今日总结')
    await leave()
    await at('.nt').waitFor()
    await page.waitForFunction((y) => scrollY === y, place)
    await settle()
    assert.ok(await focused(from(pull)))
  }
  // What was set on the page is set again after the way back, and takes neither focus nor place.
  await page.getByRole('button', { name: /^全部场次 \(\d+\)$/ }).click()
  await figure('heal').click()
  await at('#nt-members').waitFor()
  await table(5).scrollIntoViewIfNeeded()
  await table(5).click()
  await at('.raid-member').waitFor()
  await back.click()
  await settle()
  assert.ok(await focused(table(5)))
  assert.equal(await at('#nt-totals').innerText(), '全部首领战统计')
  assert.equal(await figure('heal').getAttribute('aria-pressed'), 'true')
  assert.equal(await page.locator('#nt-members').count(), 1)
  // Whoever left for another page begins anew.
  await at('.brand-home').click()
  await at('nav [data-page=night]').click()
  await at('.nt').waitFor()
  assert.equal(await at('#nt-totals').innerText(), '击杀统计')
  assert.equal(await page.locator('#nt-members').count(), 0)
  // The line opens the last pull, but two of its figures belong to the one that got furthest. The
  // first deaths open on the tab that shows them. The way back leads to the mark of that pull.
  const amethrax = boss(3484)
  for (const [figure, tab] of [['.nt-fall', 'death'], ['.nt-low', 'damage']]) {
    assert.match(await amethrax.locator(figure).getAttribute('title'), /^第 2 次 · 未击杀/)
    await amethrax.locator(figure).click()
    await at(`.record-tabs .${tab}[aria-selected=true]`).waitFor()
    assert.ok((await at('.pullPicker').innerText()).includes('第 2 / 3 次'))
    await back.click()
    await settle()
    assert.ok(await focused(columns(3484).nth(1)))
  }
  // A boss opens to one line for each pull. The way back finds them open and the line that was left.
  assert.equal(await boss(3491).locator('button.nt-count').count(), 0)
  const tries = page.locator('.nt-pull')
  await boss(3490).locator('.nt-count').click()
  assert.equal(await tries.count(), 14)
  assert.deepEqual(await texts('.nt-pull:last-child > *'), [
    '第14次22:29', '未击杀', '集中减员06:15·8人', '3.2%', '暗影之池4/8', '8', '06:29',
  ])
  assert.deepEqual(await smallTargets(), [])
  await tries.nth(12).locator('.nt-name').click()
  await at('.record-tabs .damage[aria-selected=true]').waitFor()
  assert.ok((await at('.pullPicker').innerText()).includes('第 13 / 14 次'))
  await back.click()
  await settle()
  assert.equal(await tries.count(), 14)
  assert.ok(await focused(tries.nth(12).locator('.nt-name')))
  await tries.nth(12).locator('.nt-fall').click()
  await at('.record-tabs .death[aria-selected=true]').waitFor()
  await back.click()
  await boss(3490).locator('.nt-count').click()
  assert.equal(await tries.count(), 0)
  // The keyboard focus is drawn around text without edges and around narrow marks, not over them.
  await figure('damage').click()
  const covered = await page.evaluate(() =>
    ['.nt-block', '.nt-pulls button', 'button.nt-low', 'button.nt-fall', '.nt-members thead button']
      .filter((control) => {
        const el = document.querySelector(control)
        el.focus({ focusVisible: true })
        return parseFloat(getComputedStyle(el).outlineOffset) < 0
      }),
  )
  assert.deepEqual(covered, [])
  await at('.nt-close').click()
  await columns(3490).last().focus()
  assert.deepEqual(await stops(columns(3490)), [13])
  await page.keyboard.press('ArrowLeft')
  assert.ok(await focused(columns(3490).nth(12)))
  assert.deepEqual(await stops(columns(3490)), [12])

  const [older, newer] = [at('.nt-switch button'), page.locator('.nt-switch button').last()]
  assert.ok(await newer.isDisabled())
  // The arrow that has come to the end keeps the keyboard focus.
  await older.press('Enter')
  assert.equal(await at('.nt-head h1').innerText(), '1 月 5 日 周一')
  assert.ok(await older.isDisabled())
  assert.ok(await focused(older))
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
  assert.ok(await focused(at('.nt-copy')))

  // The evening as a picture. No member is in it, so there is nothing to choose about names.
  const asPicture = page.getByRole('button', { name: '导出图片' })
  await asPicture.click()
  assert.equal(await page.locator('.picture-bar .keep-names').count(), 0)
  await verifyPicture(page, 'ForeverLens-今日总结-2026-01-07.png', '已复制')
  await page.keyboard.press('Escape')
  assert.equal(await page.locator('.picture-view').count(), 0)
  assert.ok(await focused(asPicture))

  // Members: the search that finds nobody has a way out, and the file follows the choice of names.
  const find = at('.nt-find input')
  const csv = at('.nt-csv')
  await at('.nt-more').click()
  assert.equal(await people.count(), 10)
  assert.deepEqual((await texts('.nt-members tbody td:nth-child(2)')).slice(0, 2), ['6/6', '6/6'])
  await find.fill('没有这个人')
  assert.match(await at('.nt-nobody').innerText(), /没有匹配的成员/)
  assert.ok(await csv.isDisabled())
  await at('.nt-nobody button').click()
  assert.ok(await focused(find))
  assert.equal(await people.count(), 10)
  // What is typed here is somebody's name, or the number that stood for it. It goes with them.
  const eye = at('.square:has(.lucide-eye, .lucide-eye-off)')
  for (const [text, gone] of [['队员3-测试', '测试甲'], ['队员 03', '队员 03']]) {
    await find.fill(text)
    assert.equal(await people.count(), 1)
    await eye.click()
    assert.equal(await find.inputValue(), '')
    assert.equal(await people.count(), 10)
    assert.ok(!(await at('.app').evaluate((el) => el.outerHTML)).includes(gone))
  }
  await head('成员').getByRole('button').click()
  assert.equal(await head('成员').getAttribute('aria-sort'), 'ascending')
  assert.equal(await people.first().innerText(), '队员1-测试甲\n记录者')
  assert.equal(await page.locator('.nt-person .fl-recorder').count(), 1)
  await figure('boss').click()
  assert.equal(await head('其中对首领本体').getAttribute('aria-sort'), 'descending')
  const [plain, plainFile] = await saved(() => csv.click())
  assert.equal(plain, 'ForeverLens-今日总结-深穴-击杀.csv')
  const table1 = await readFile(plainFile, 'utf8')
  assert.match(table1, /^\uFEFF"成员","场次","总场次","击杀战总伤害"/)
  assert.doesNotMatch(table1, /测试甲/)
  await at('.nt-members .keep-names input').check()
  const [named, namedFile] = await saved(() => csv.click())
  assert.equal(named, 'ForeverLens-今日总结-深穴-击杀-2026-01-07.csv')
  assert.match(await readFile(namedFile, 'utf8'), /"队员1-测试甲"/)
  await at('.nt-members .keep-names input').uncheck()

  async function look(evening, widths, expected) {
    for (const theme of ['dark', 'light']) {
      if ((await at('html').getAttribute('data-theme')) !== theme) await at('.theme-btn').click()
      for (const [language, words] of Object.entries(expected)) {
        await at('.lang-btn').selectOption(language)
        await at(`html[lang="${language}"] .nt`).waitFor()
        await page.mouse.move(0, 0)
        // Names of members and of creatures that no table knows stay as the log has them.
        const content = await page.evaluate(() => {
          const root = document.querySelector('.nt').cloneNode(true)
          const own = '.nt-person' + (document.documentElement.lang === 'en' ? ', .nt-trash .nt-name' : '')
          root.querySelectorAll(own).forEach((el) => el.remove())
          return [root.innerText, ...[...root.querySelectorAll('[title]')].map((el) => el.title)].join('\n')
        })
        assert.match(content, words)
        if (language === 'en') assert.doesNotMatch(content, /[㐀-鿿]/)
        if (language === 'zh-TW') assert.doesNotMatch(content, /[开战击杀领时钟亚复]/)
        for (const width of widths) {
          const view = [evening, theme, language, width].join(' ')
          await page.setViewportSize({ width, height: 900 })
          await page.evaluate(() => scrollTo(0, 0))
          await settle()
          // Every line of text stays inside its panel and clear of the others and the columns.
          const issues = await page.evaluate(() => {
            const bad = []
            const lines = [...document.querySelectorAll('.nt-pulls button, .nt-block')].map((column) => {
              const { left, right, top, bottom } = column.getBoundingClientRect()
              return { text: 'column', left, right, top, bottom }
            })
            if (document.documentElement.scrollWidth > innerWidth + 1) bad.push('page')
            const root = document.querySelector('.nt')
            const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT)
            while (walker.nextNode()) {
              const text = walker.currentNode.textContent.trim()
              const parent = walker.currentNode.parentElement
              // Narrow lines name their figures themselves. The heads are only read aloud then.
              const heads = parent.closest('thead') ?? root
              if (!text || parent.closest('option') || getComputedStyle(heads).clipPath !== 'none')
                continue
              const range = document.createRange()
              range.selectNodeContents(walker.currentNode)
              const panel = parent.closest('.nt-head, .nt-card').getBoundingClientRect()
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
  const widths = [1600, 1280, 1024, 768, 375, 320]
  await look('evening', widths, {
    'zh-CN': /击杀首领[^]*未击杀[^]*死因[^]*成员/,
    'zh-TW': /擊殺首領[^]*未擊殺[^]*死因[^]*成員/,
    en: /Bosses killed[^]*Not killed[^]*Causes of death[^]*members/,
  })
  const [english, englishFile] = await saved(() => csv.click())
  assert.equal(english, 'ForeverLens-Tonight-The Barrow Deeps-kills.csv')
  assert.doesNotMatch(await readFile(englishFile, 'utf8'), /[㐀-鿿]/)

  // The switch was in use. A later evening comes up by itself all the same.
  await page.setViewportSize({ width: 1280, height: 800 })
  await at('.lang-btn').selectOption('zh-CN')
  await load('later.txt', laterLog())
  assert.equal(await at('.nt-head h1').innerText(), '1 月 9 日 周五')
  assert.ok(await newer.isDisabled())
  // Only a raid has a total.
  assert.equal(await at('.nt-head dd').innerText(), '3')
  // A dungeon tells how long the run took, a raid how many bosses it has.
  assert.deepEqual(await texts('.nt-raid > header'), [
    '诺莫瑞根击杀120:00–20:01全程1分钟脱战<1分钟',
    '挖掘场：湿地击杀120:10–20:18全程8分钟脱战1分钟',
    '深穴1/9',
  ])
  assert.deepEqual(await texts('.nt-parts li'), [
    '首领战21分钟19%', '小怪3分钟3%', '脱战22分钟20%', '无记录1小时2分58%',
  ])
  assert.deepEqual(await texts('.nt-legend p'), ['最长脱战9分钟·20:01–20:10换副本'])
  assert.equal(await at('.nt-lost[title]').getAttribute('title'), '无记录 20:18–21:20')
  await figure('uses').click()
  await look('later', [1280, 768, 375, 320], {
    'zh-CN': /无记录[^]*击杀[^]*5\.0%[^]*坠落/,
    'zh-TW': /無紀錄[^]*擊殺[^]*5\.0%[^]*墜落/,
    en: /Not logged[^]*Killed[^]*5\.0%[^]*Falling/,
  })

  // Whoever opens a saved report sees the pulls that were counted when it was saved.
  await page.setViewportSize({ width: 1280, height: 800 })
  await at('.lang-btn').selectOption('zh-CN')
  await load('reset.txt', resetLog())
  assert.deepEqual((await texts('.nt-head dt')).slice(1), ['有效开怪', '全程'])
  const pulls = page.locator('.nt-head dd').nth(1)
  assert.equal(await pulls.innerText(), '1 次')
  await at('.nt-resets summary').click()
  await at('.nt-restore').click()
  assert.equal(await pulls.innerText(), '2 次')
  assert.equal(await at('.nt-restore').innerText(), '撤销计入')
  await at('button[title="另存个人复盘"]').click()
  const [, report] = await saved(() => page.getByRole('button', { name: '保存 HTML' }).click())
  const reader = await browser.newPage({ locale: 'zh-CN', reducedMotion: 'reduce' })
  await watch(reader)
  // The browser keeps a download without its ending.
  await rename(report, report + '.html')
  await reader.goto(pathToFileURL(report + '.html').href, { timeout: 45000 })
  await reader.locator('nav [data-page=night]').first().click()
  assert.equal(await reader.locator('.nt-head dd').nth(1).innerText(), '2 次')
  await reader.locator('.nt-resets summary').click()
  await reader.locator('.nt-restore').click()
  assert.equal(await reader.locator('.nt-head dd').nth(1).innerText(), '1 次')
  await reader.close()

  // A single pull is the whole evening and needs no line of time.
  await load('lone.txt', loneLog())
  assert.deepEqual(await texts('.nt-head dd'), ['0/9', '1次', '1分钟'])
  assert.equal(await page.locator('.nt-time').count(), 0)
  assert.equal(await rows.count(), 1)
  // The death that opens is the first of those that came together, not the one long before.
  await at('.nt-fall').press('Enter')
  const deaths = page.locator('button.pr-logrow')
  await deaths.first().waitFor()
  assert.deepEqual(await deaths.evaluateAll((list) => list.map((row) => row.ariaPressed)), [
    'false', 'true', ...Array(7).fill('false'),
  ])

  // This death and the wipe as pictures: codes for the members until somebody asks for names.
  async function exports(what, member) {
    await page.getByRole('button', { name: '导出图片' }).click()
    const keep = at('.picture-bar .keep-names input')
    assert.equal(await keep.isChecked(), false)
    const file = 'ForeverLens-' + what
    await verifyPicture(page, file + (member ? '-队员 10' : '') + '.png', '已复制，不含姓名')
    const title = () => at('.picture-view').getAttribute('aria-label')
    assert.doesNotMatch(await title(), /测试甲/)
    await keep.check()
    await at('.picture-bar').getByText('含真实角色名，分享前请先取得许可').waitFor()
    assert.equal((await title()).includes('队员10-测试甲'), member)
    await verifyPicture(page, file + (member ? '-队员10-测试甲' : '') + '-20260114-2000.png', '已复制，含姓名')
    // The next picture starts without names again.
    await page.keyboard.press('Escape')
  }
  await exports('阵亡详情-悲伤之井-第 1 次', true)
  await at('nav [data-page=review]').click()
  await exports('团灭经过-悲伤之井-第 1 次', false)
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
  await verifyNames()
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
  // Back in the browser closes it too, and the page under it stays.
  await at('.fit-actions button:last-child').click()
  await at('.fit-large[open]').waitFor()
  await p.goBack()
  await at('.fit-large').waitFor({ state: 'detached' })
  await at('.app[data-view=best]').waitFor()
  await at('.best-weapons [data-slot="16"] button').click()
  await at('.fit-model[data-status=ready] canvas[data-weapon=ranged]').waitFor()
  await at('.fit-weapon').click()
  await at('.fit-model[data-status=ready] canvas[data-weapon=melee]').waitFor()
  const panelShoulder = at('.best-doll [data-best="280897"] .best-gear')
  await panelShoulder.hover()
  await at('.loot-tip-lines').waitFor()
  await panelShoulder.click()
  await at('.loot-tooltip').waitFor({ state: 'detached' })
  const drop = at('.best-detail[data-selected="280897"] [data-drop="279028"]')
  await drop.scrollIntoViewIfNeeded()
  await p.evaluate(() => window.scrollBy(0, 40))
  const place = await p.evaluate(() => scrollY)
  await drop.click()
  await at('.loot-match [data-item="279028"]').waitFor()
  await at('.workspace-back').click()
  await p.waitForFunction((y) => scrollY === y, place)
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
  await at('dialog .filters input').fill(await at('.fightRow[aria-current] strong').innerText())
  assert.equal(await p.locator('.fightRow[aria-current]').count(), 1)
  const stamp = (await at('.fightRow[aria-current] time').innerText()).split(/\s+/).at(-1)
  await at('dialog .filters input').fill(stamp)
  const after = await p.locator('.fightRow').count()
  assert.ok(after > 0 && after < before)
  assert.equal(Number(await at('.chips [aria-pressed=true] small').innerText()), after)
  await at('.clear-library').click()
  assert.equal(await p.locator('.fightRow').count(), before)
  await p.keyboard.press('Escape')
  await at('.home-demo').click()
  await at('.record-tabs .supplies').click()
  await at('.record-tabs .supplies[aria-selected=true]').waitFor()
  await at('.su-person').waitFor()
  await verifyCorners('supplies')
  for (const mark of ['.su-track .su-mana', '.su-detail li small button']) await verifyReach(mark)
  await resize(320)
  await verifyCorners('narrow supplies')
  assert.deepEqual(
    await at('.su-filter select').evaluate((el) =>
      [...el.options].filter((o) => o.text.includes('·')).map((o) => o.value),
    ),
    ['inferred', 'confirmed', 'unknownFlask'],
    'The filter of the members should say how sure the log is about each flask',
  )
  await verifyMana(resize)
  await resize(1500)
  await at('.record-tabs .supplies').press('Home')
  assert.ok(await focused('.record-tabs .damage'))
  await p.keyboard.press('Enter')
  await at('.raid-member').waitFor()
  await verifyCorners('summary')
  await verifyLabels(resize)
  await verifyFight()
  await verifyHiddenNames()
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
  // The casts on a phone: every figure is whole, and the flag at a death has room for the name.
  await at('.record-tabs .casts').click()
  await at('.ct-facts').waitFor()
  for (const width of [1024, 641, 412, 390, 320, 1500]) {
    await resize(width)
    const cut = await p.evaluate((narrow) => {
      const edge = (x) => x.closest('.ct-facts, .ct-readout').getBoundingClientRect().right + 1
      const facts = [...document.querySelectorAll('.ct-fact, .ct-fact *')].filter((x) => x.getBoundingClientRect().right > edge(x))
      const names = [...document.querySelectorAll('.ct-flag [data-raw=name]')].filter((x) => x.clientWidth < 30)
      return [...facts, ...(narrow ? [] : names)].map((x) => x.textContent)
    }, width < 390)
    assert.deepEqual(cut, [], 'Cut off on the casts page at ' + width)
  }
  await at('.record-tabs .damage').click()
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
  assert.equal(await at('.ftable [aria-pressed=true]').getAttribute('title'), current)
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
      // Narrow tables keep their heads for screen readers alone.
      const heads = parent.closest('thead')
      if (heads && getComputedStyle(heads).clipPath !== 'none') continue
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
// The words on a chosen row and above a chart, where the ground is not that of the card.
async function verifyInks() {
  await p.setViewportSize({ width: 1440, height: 950 })
  const nav = (page) => at(`header nav [data-page=${page}]`).click()
  const chosen = ':is([aria-pressed=true], [aria-current]:not([aria-current=false]))'
  await nav('summary')
  await at('.record-tabs .loadout').click()
  for (const mark of ['.fl-recorder', '.lo-warn']) {
    const row = at(`.lo-row:has(${mark})`)
    await row.click()
    await measure(row.and(p.locator(chosen)), 'chosen member with ' + mark)
  }
  await at('.record-tabs .aura').click()
  await measure(at('.fl-lane.axis-head'), 'time above the buffs')
  // The page keeps the tab that was open last.
  await at('.record-tabs .damage').click()
  await nav('journal')
  for (const result of ['kill', 'wipe']) {
    const row = at(`.journal-history .fl-row:has(.${result})`)
    await row.click()
    await measure(row.and(p.locator(chosen)), 'chosen pull, a ' + result)
  }
  await nav('summary')
  await at('.home-library').click()
  await measure(at('.fightRow' + chosen), 'chosen fight in the list')
  await p.keyboard.press('Escape')
  await at('.brand-home').click()
  const low = measures.filter((m) => !(m.low >= m.min)).map((m) => [m.id, m.text, m.low])
  assert.deepEqual(low, [])
  console.log('PASS words on chosen rows', Math.min(...measures.map((m) => m.low)))
}
// A notebook shows 690 pixels of a page. Each one has its first figures there, not only its title
// and its filters. The lists of members say who recorded the log as long as names are shown.
async function verifyFirstScreen() {
  await p.setViewportSize({ width: 1366, height: 690 })
  const nav = (page) => at(`header nav [data-page=${page}]`).click()
  const tab = async (name) => {
    await nav('summary')
    if (await p.locator('.pr-top .pr-action').count()) await at('.pr-top .pr-action').click()
    await at('.record-tabs .' + name).click()
  }
  const tool = async (name) => {
    await nav('analysis')
    await at(`.analysis-tools [data-tool=${name}]`).click()
  }
  const review = async (part) => {
    await nav('review')
    await p.locator('.co-nav button')[part]().click()
  }
  const tabs = ['damage', 'heal', 'taken']
  // The rows that hold figures, how many of them are seen whole, and whether they are members.
  const views = {
    home: [() => at('.brand-home').click(), '.current-title', 1],
    night: [() => nav('night'), '.nt-boss', 1],
    ...Object.fromEntries(tabs.map((t) => [t, [() => tab(t), '.raid-member', 6, 'members']])),
    enemies: [() => tab('enemies'), '.rs-rank', 1],
    casts: [() => tab('casts'), '.ct-lane, .ct-table tbody tr', 4],
    interrupt: [() => tab('interrupt'), '.pr-logrow[aria-pressed]', 1],
    dispel: [() => tab('dispel'), '.pr-logrow[aria-pressed]', 1],
    death: [() => tab('death'), '.pr-logrow[aria-pressed]', 1],
    aura: [() => tab('aura'), '.fl-effect-list > button', 4],
    supplies: [() => tab('supplies'), '.su-person', 5, 'members'],
    mana: [async () => (await tab('supplies'), at('.resource-switch .mana').click()), '.mana-team tbody tr', 3, 'members'],
    loadout: [() => tab('loadout'), '.lo-row', 5, 'members'],
    member: [async () => (await tab('damage'), at('.raid-member button').click()), '.pr-gridrow[aria-pressed]', 2],
    battle: [() => nav('battle'), '.stats .person', 8, 'members'],
    review: [() => review('first'), '.rv-event', 1],
    plan: [() => review('last'), '.co-planrow, .co-row[aria-pressed]', 1],
    find: [() => tool('find'), '.frow:not(.fhead)', 5],
    compare: [() => tool('compare'), '.at-metric:not(.at-legend)', 4],
    // Opened from the daily summary, the head has a button back and the bosses move below the name.
    analysis: [async () => {
      await nav('night')
      await at('.nt-boss[data-encounter="3487"] .nt-pulls button').click()
      await at('.summary-back').waitFor()
      await tool('analysis')
    }, '.is-data', 4],
    best: [() => nav('best'), '.best-gear', 6],
    talents: [() => nav('talents'), '.plan-grid button', 20],
  }
  const seen = {}
  for (const [name, [go, rows, least, members]] of Object.entries(views)) {
    await go()
    await at(rows).waitFor()
    seen[name] = await p.evaluate(({ rows }) => {
      scrollTo(0, 0)
      const boxes = [...document.querySelectorAll(rows)]
        .map((el) => el.getBoundingClientRect())
        .filter((box) => box.width)
      return [Math.round(boxes[0].top), boxes.filter((box) => box.top >= 0 && box.bottom <= innerHeight).length]
    }, { rows })
    assert.ok(seen[name][1] >= least, name + ' shows ' + seen[name][1] + ' rows on a notebook, not ' + least)
    // Bare words with an arrow lead elsewhere, those with a question mark explain. Both are violet.
    const stray = await p.evaluate(() => {
      const probe = document.body.appendChild(document.createElement('i'))
      probe.style.color = 'var(--accent)'
      const accent = getComputedStyle(probe).color
      probe.remove()
      const arrow = ':is(.lucide-chevron-right, .lucide-arrow-right, .lucide-arrow-up-right):last-child'
      const help = ':is(.lucide-circle-question-mark, .lucide-info):first-child'
      return [...document.querySelectorAll('main :is(button, summary, a)')]
        .filter((el) => el.checkVisibility() && !el.disabled && el.innerText.trim())
        .filter((el) => el.querySelector(`:scope > ${el.closest('footer') ? help : `${arrow}, :scope > ${help}`}`))
        .filter((el) => !el.closest('td, th, .fl-row, .fl-pick') && !el.querySelector('img'))
        .filter((el) => {
          const s = getComputedStyle(el)
          const bare = s.backgroundColor === 'rgba(0, 0, 0, 0)' && s.backgroundImage === 'none'
          return bare && s.boxShadow === 'none' && !parseFloat(s.borderTopWidth) && s.color !== accent
        })
        .map((el) => el.innerText.trim())
    })
    assert.deepEqual(stray, [], name + ' has a link that is not violet')
    if (members) {
      const label = p.locator(rows).locator('.fl-recorder')
      assert.equal(await label.count(), 1, name + ' does not say who recorded the log')
      assert.equal(await label.innerText(), lang === 'en' ? 'Recorder' : lang === 'zh-TW' ? '記錄者' : '记录者')
      const eye = p.locator('.square:has(.lucide-eye, .lucide-eye-off)')
      await eye.click()
      assert.equal(await p.locator('.fl-recorder').count(), 0, name + ' tells the recorder while names are hidden')
      await eye.click()
      await label.waitFor()
    }
  }
  // A bar says how much an entry has beside the first one. The number for the whole stands in words.
  for (const [name, bars, amounts] of [
    ['member', '.pr-gridrow[aria-pressed] .pr-name > i', '.pr-gridrow[aria-pressed] > strong'],
    ['analysis', '.is-data .is-rowname > i > i', '.is-data > :nth-child(2)'],
    ['enemies', '.rs-details summary > i', '.rs-details summary > b'],
  ]) {
    await views[name][0]()
    await at(bars).waitFor()
    const shares = await p.locator(bars).evaluateAll((all) => all.map((el) => parseFloat(el.style.width)))
    const values = (await p.locator(amounts).allInnerTexts()).map((s) => +s.replace(/\D/g, ''))
    assert.ok(shares.length > 1 && shares.length === values.length, name)
    assert.equal(shares[0], 100, name)
    for (const [i, share] of shares.entries())
      assert.ok(Math.abs(share - (100 * values[i]) / values[0]) < 0.2, name + ' ' + i)
  }
  // What is full by itself stays a share of that: a buff that was up for half of the fight fills half.
  await tool('analysis')
  await p.locator('.is-modes button').nth(5).click()
  await at('.is-data').waitFor()
  const covered = await p.locator('.is-data').evaluateAll((all) => all.map((row) => [
    parseFloat(row.querySelector('.is-rowname > i > i').style.width),
    parseFloat([...row.children].map((el) => el.textContent.replace('≈', '')).find((s) => /^[\d.]+%$/.test(s))),
  ]))
  assert.ok(covered.length > 1)
  for (const [bar, share] of covered) assert.ok(Math.abs(bar - share) < 0.2, bar + ' for ' + share)
  // Whatever the window, a switch and a table end where their place does, and no page moves sideways.
  // What a line hides without a scroll bar has a sign: an arrow.
  for (const [name, [go, rows]] of Object.entries(views)) {
    await p.setViewportSize({ width: 1366, height: 690 })
    await go()
    await at(rows).waitFor()
    for (const width of [1366, 1040, 990, 520, 360]) {
      await p.setViewportSize({ width, height: 720 })
      await p.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))))
      const stray = await p.evaluate(() => {
        const end = (el) => el.getBoundingClientRect().right
        const name = (el) => el.className || el.parentElement.className + ' ' + el.tagName
        const rolls = (el) => getComputedStyle(el).overflowX !== 'visible'
        const shown = (el) => el?.checkVisibility() && el.offsetWidth > 0
        return [
          ...(document.documentElement.scrollWidth > innerWidth + 1 ? ['the page'] : []),
          ...[...document.querySelectorAll('main :is(.fl-switch, table)')].filter(shown).filter((el) =>
            (!rolls(el.parentElement) && end(el) > end(el.parentElement) + 1) ||
            (!rolls(el) && end([...el.children].findLast(shown)) > end(el) + 1)).map(name),
          ...[...document.querySelectorAll('main div')].filter(shown).filter((el) =>
            getComputedStyle(el).scrollbarWidth === 'none' && el.scrollWidth > el.clientWidth + 1 &&
            ![...el.parentElement.querySelectorAll(':scope > button')].some(shown)).map((el) => name(el) + ' hides something'),
        ]
      })
      assert.deepEqual(stray, [], name + ' at ' + width)
    }
  }
  await p.setViewportSize({ width: 1366, height: 690 })
  // The way back from the home page leads to the table of the team again.
  await tab('damage')
  await at('.brand-home').click()
  console.log('PASS first screen of a notebook', JSON.stringify(seen))
}
// A low window keeps the phases of a pull in one line, and a long pull has more of them than fit.
async function verifyPhases() {
  await p.setViewportSize({ width: 1040, height: 720 })
  await at('header nav [data-page=analysis]').click()
  await at('.analysis-tools [data-tool=analysis]').click()
  await at('.boss-pick[data-encounter="3490"]').click()
  const line = at('.an-phases')
  const phases = line.locator('button')
  const arrows = p.locator('.is-facets .fl-strip > button')
  const more = (ends) =>
    p.waitForFunction((ends) => document.querySelector('.an-phases')?.dataset.more.trim() === ends, ends)
  // The signs follow in the frame after the line has moved.
  const frame = () =>
    p.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))))
  // How far a phase stands inside its line, from the left end and from the right one.
  const place = (phase) => phase.evaluate((el) => {
    const [box, own] = [el.parentElement, el].map((e) => e.getBoundingClientRect())
    return [own.left - box.left, box.right - own.right]
  })
  await more('end')
  assert.ok((await place(phases.last()))[1] < 0, 'All phases fit, so this checks nothing')
  assert.deepEqual([await arrows.first().isVisible(), await arrows.last().isVisible()], [false, true])
  // The wheel moves the line and not the page, until the line is at its end.
  await phases.nth(1).hover()
  await p.mouse.wheel(0, 60)
  await more('start end')
  assert.equal(await p.evaluate(() => scrollY), 0)
  while (await arrows.last().isVisible()) {
    await arrows.last().click()
    await frame()
  }
  await more('start')
  assert.ok((await place(phases.last()))[1] > -1)
  await line.hover()
  await p.mouse.wheel(0, 60)
  await p.waitForFunction(() => scrollY > 0)
  // On the keyboard each phase comes clear of the ends that fade.
  const clear = async (i) => {
    await frame()
    const [from, to] = await place(phases.nth(i))
    const ends = await line.getAttribute('data-more')
    assert.ok(from > (ends.includes('start') ? 39 : -1) && to > (ends.includes('end') ? 39 : -1),
      'Phase ' + i + ' is not seen whole: ' + [from, to, ends])
  }
  const last = (await phases.count()) - 1
  await phases.last().press('Home')
  await clear(0)
  for (let i = 1; i <= last; i++) {
    await p.keyboard.press('ArrowRight')
    await clear(i)
  }
  for (let i = last - 1; i >= 0; i--) {
    await p.keyboard.press('Shift+Tab')
    await clear(i)
  }
  // A tall window has a second line for them.
  await p.setViewportSize({ width: 1040, height: 900 })
  await more('')
  assert.equal(await arrows.filter({ visible: true }).count(), 0)
  await at('.brand-home').click()
  console.log('PASS phases in one line with arrows, wheel and keyboard')
}
// What stands above the list of the review: a heading that counts as the list does, and the deaths
// in their order, as many as there is room for. The conclusion is the same as above the ranking.
async function verifyReview() {
  await p.setViewportSize({ width: 1366, height: 690 })
  const go = (page) => at(`header nav [data-page=${page}]`).click()
  const load = async (name, text) => {
    await at('.brand-home').click()
    const buffer = Buffer.from(text)
    await at('input[type=file]').setInputFiles({ name, mimeType: 'text/plain', buffer })
    await at('nav [data-page=summary][aria-current=page]').waitFor()
    await at('.fight-head').waitFor()
  }
  // Seven members hit at once are one row, and one in the heading.
  await load('volley.txt', volleyLog())
  await go('review')
  // The page keeps the tab that was open last.
  await at('.co-nav button').click()
  await at('.rv-event').waitFor()
  assert.equal(await p.locator('.rv-event').count(), 3)
  assert.match(await at('.rv-lead h2').innerText(), /^3 /)
  assert.equal(await at('.co-nav b').innerText(), '3')

  const course = () => at('.rv-trail > div').evaluate((box) => {
    const all = [...box.children]
    const rest = parseInt(all.pop().innerText.replace(/\D+/, ''))
    return { seen: all.length, all: all.length + rest, lines: new Set(all.map((el) => el.offsetTop)).size }
  })
  const eye = at('.square:has(.lucide-eye, .lucide-eye-off)')
  await load('fallen.txt', fallenLog())
  await go('review')
  await at('.rv-rest').waitFor()
  const named = await course()
  await eye.click()
  await p.waitForFunction((n) => document.querySelector('.rv-trail > div').children.length - 1 > n, named.seen)
  // Numbers are shorter than names, so more of them fit. Changed on another page it is the same.
  const numbered = await course()
  await go('summary')
  await eye.click()
  await go('review')
  await p.waitForFunction((n) => document.querySelector('.rv-trail > div').children.length - 1 === n, named.seen)
  for (const { all, lines } of [named, numbered, await course()]) assert.deepEqual([all, lines], [40, 1])
  // The button goes, and the first death it brings has the focus.
  await at('.rv-rest').press('Enter')
  assert.equal(await p.locator('.rv-trail button').count(), 40)
  assert.equal(await at('.rv-trail > div').evaluate((box) => [...box.children].indexOf(document.activeElement)), named.seen)

  // Several deaths within seconds are red, one alone is gold: above the ranking and in the review.
  const ink = (box) => at(box + ' .wipe-line time').evaluate((el) => {
    const { color } = getComputedStyle(el)
    return ['red', 'gold'].find((name) => {
      el.style.color = `var(--${name})`
      return getComputedStyle(el).color === color
    })
  })
  for (const [name, text, colour] of [['fallen (2).txt', fallenLog(), 'red'], ['stand.txt', lastStandLog(), 'gold']]) {
    await load(name, text)
    assert.equal(await ink('.wipe-note'), colour)
    // On the first attempt nothing stands beside the advice, so it has the whole line.
    assert.equal(await p.locator('.wipe-last').count(), 0)
    const [line, links] = await Promise.all(['p', 'div'].map((s) => at('.wipe-note > ' + s).boundingBox()))
    assert.ok(Math.abs(line.x + line.width - links.x - links.width) < 1, 'The advice ends before its line does')
    await go('review')
    assert.equal(await ink('.rv-lead'), colour)
  }
  console.log('PASS heading, course of deaths and colours of the review')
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
  await verifyFirstScreen()
  await verifyPhases()
  await verifyInks()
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
    await measure(at('.fight-head'), width + '-summary')
    await at('.raid-switch').click()
    const cards = p.locator('.zone-card')
    assert.equal(await cards.count(), 3)
    for (let i = 0; i < 3; i++) {
      const card = cards.nth(i)
      assert.equal(await card.locator('.instance-paint').getAttribute('data-art'), 'original')
      const name = await card.locator('strong').innerText()
      assert.ok((await card.getAttribute('title')).startsWith(name + ' · '), name)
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
    await measure(at('.fight-head'), width + '-wipe')
    await at('nav [data-page=review]').click()
    await measure(at('.fight-head'), width + '-review')
    assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1))
    await at('.pull-compare').click()
    const times = await p.locator('.at-intro time').allInnerTexts()
    assert.ok(times[0].includes('01-13 ' + pulls[0]))
    assert.ok(times[1].includes('01-03 ' + pulls[1]))
  }
  // Sonya's demo wipe fills her whole page and ends with ten deaths behind one marker.
  await p.setViewportSize({ width: 1500, height: 960 })
  await p.locator('.home-recent-row').nth(3).click()
  await at('nav [data-page=summary]').click()
  await at('.sy-desk').waitFor()
  const figures = await p.locator('.sy-tabs b').allInnerTexts()
  assert.equal(figures.length, 5)
  assert.ok(figures.every((v) => /[1-9]/.test(v)), figures.join(' | '))
  const crowd = at('.loss-tick.is-crowd')
  assert.equal(await crowd.innerText(), '10')
  await crowd.press('Enter')
  const names = p.locator('.death-list button')
  assert.equal(await names.count(), 10)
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
  // The note about a break in the log and the map of the replay name the raid as the page does.
  await at('input[type=file]').setInputFiles({
    name: 'break.txt',
    mimeType: 'text/plain',
    buffer: Buffer.from([resetLog(), resetLog().replaceAll(' 20:', ' 22:')].join('\n')),
  })
  const note = at('.recording-note summary span')
  await note.waitFor()
  const raid = await at('.raid-switch strong').innerText()
  assert.ok((await note.innerText()).includes(raid + ' · '))
  await at('nav [data-page=battle]').click()
  await at('.floorChoice').waitFor()
  assert.ok((await at('.floorChoice').getAttribute('title')).endsWith(raid))
  // A pull of Sonya that ended before her last phase has one line instead of five empty figures.
  await at('input[type=file]').setInputFiles({
    name: 'early.txt',
    mimeType: 'text/plain',
    buffer: Buffer.from(raidLog(20).replaceAll('9902,"模拟首领"', '3490,"索尼娅·暗影之谷"')),
  })
  await p.setViewportSize({ width: 1366, height: 690 })
  await at('nav [data-page=summary]').click()
  const desk = at('.sy-desk')
  const folded = async () => (await desk.boundingBox()).height < 44 && !(await p.locator('.sy-tabs').count())
  await desk.waitFor()
  assert.ok(await folded(), 'The card of Sonya takes more than a line without her last phase')
  await at('.sy-close').click()
  await at('[data-sy-view=move]').waitFor()
  assert.equal(await p.locator('.sy-tabs button').count(), 5)
  await at('.sy-close').click()
  assert.ok(await folded())
  await verifyReview()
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
