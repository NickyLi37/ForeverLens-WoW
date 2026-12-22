// Run after building either variant of the addon. Chromium approximates the
// client fonts. Use addonPreview.mjs to inspect colours and spacing separately.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { chromium } from 'playwright-core'

const results = execFileSync(
  process.env.PYTHON || 'python',
  ['tests/addon/measure.py', ...process.argv.slice(2)],
  { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 },
)
  .trim()
  .split(/\r?\n/)
  .map((line) => JSON.parse(line))

// These match the UI slider's limits and the font stack of addonPreview.mjs.
const scales = [0.7, 1, 1.35]
async function measure({ locale, rows, scales }) {
  document.documentElement.lang = locale.slice(0, 2) + '-' + locale.slice(2)
  document.body.replaceChildren()
  const items = []
  const fragment = document.createDocumentFragment()
  for (const [view, text, w, h, size, parentScale, wrap, maxLines] of rows) {
    for (const scale of scales) {
      const k = parentScale * scale
      const box = document.createElement('div')
      const span = document.createElement('span')
      Object.assign(box.style, {
        width: w * k + 'px',
        height: h * k + 'px',
        fontSize: size * k + 'px',
        whiteSpace: wrap ? 'pre-wrap' : 'pre',
      })
      span.textContent = text
      box.append(span)
      fragment.append(box)
      const linesHeight = maxLines ? size * 1.2 * maxLines : h
      items.push({ span, view, text, w: w * k, h: Math.min(h, linesHeight) * k, scale })
    }
  }
  document.body.append(fragment)
  await document.fonts.ready
  const issues = []
  for (const { span, view, text, w, h, scale } of items) {
    // Chromium rounds scroll sizes to whole pixels. Match the preview tolerance.
    if (span.scrollWidth > w + 1.5 || span.scrollHeight > h + 1.5) {
      issues.push({
        view, text, scale,
        overWidth: Math.max(0, Math.ceil(span.scrollWidth - w)),
        overHeight: Math.max(0, Math.ceil(span.scrollHeight - h)),
      })
    }
  }
  return issues
}

const browser = await chromium.launch({
  ...(process.env.FL_BROWSER ? { executablePath: process.env.FL_BROWSER } : { channel: 'msedge' }),
  headless: true,
  args: ['--disable-background-networking'],
})
try {
  const page = await browser.newPage({ deviceScaleFactor: 1.5, offline: true, serviceWorkers: 'block' })
  await page.setContent(
    '<!doctype html><html lang="zh-CN"><style>' +
      'body{margin:0;font:500 13px/1.2 "Segoe UI","Helvetica Neue","PingFang SC","Microsoft YaHei UI",sans-serif}' +
      'div{position:absolute;display:flex;align-items:center;overflow:hidden}' +
      'span{max-width:100%;overflow:hidden;text-overflow:ellipsis}</style><body></body></html>',
  )
  let total = 0
  const failures = new Map()
  for (const { locale, store, rows, layout } of results) {
    // Found in Lua: a text box outside the window, or two boxes sharing space.
    for (const [view, kind, text] of layout)
      failures.set(JSON.stringify([locale, kind, text]), { locale, view, [kind]: text })
    // Release nodes between batches; materializing every language at once would
    // retain several hundred thousand elements in the renderer.
    const batch = 1000
    assert.ok(rows.length, 'No text samples for ' + locale)
    for (let i = 0; i < rows.length; i += batch) {
      const issues = await page.evaluate(measure, { locale, rows: rows.slice(i, i + batch), scales })
      for (const { view, text, ...excess } of issues) {
        const id = JSON.stringify([locale, view, text])
        if (!failures.has(id)) failures.set(id, { locale, view, text, overflow: [] })
        failures.get(id).overflow.push(excess)
      }
    }
    total += rows.length * scales.length
    console.log(locale, store ? 'store' : 'private', rows.length, 'text boxes')
  }
  console.log(total, 'text measurements across', scales.map((s) => s * 100 + '%').join(', '))
  for (const issue of failures.values()) console.error(JSON.stringify(issue))
  assert.equal(failures.size, 0, failures.size + ' clipped, overlapping or misplaced addon texts')
} finally {
  await browser.close()
}
