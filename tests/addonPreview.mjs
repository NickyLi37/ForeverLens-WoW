// Render actual Lua frame positions and packaged TGA pixels. Chromium text is an
// approximation of the client's font renderer. No game profile or log is read.
import { execFileSync } from 'node:child_process'
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { PNG } from 'pngjs'
import { chromium } from 'playwright-core'
import { build } from 'esbuild'
import assert from 'node:assert/strict'
import '../art/profile.mjs'
import { fittingMarkup } from '../scripts/fitting.mjs'
import { lootData } from '../src/lootData.ts'
import { bossLoot } from '../src/loot.ts'
import { lootDetails } from '../src/lootDetails.ts'

const locales = process.argv.includes('--locales')
if (locales) process.env.FL_PREVIEW_LOCALES = 'zhCN,enUS,zhTW,deDE,frFR,esES,esMX,koKR,ptBR,ruRU'
const fonts = '"Segoe UI","Helvetica Neue","PingFang SC","Microsoft YaHei UI",sans-serif'
const browser = await chromium.launch({
  ...(process.env.FL_BROWSER ? { executablePath: process.env.FL_BROWSER } : { channel: 'msedge' }),
  headless: true,
  // Paint every scene in software. Reusing accelerated tiles from the
  // previous scene can change the colour of single-pixel panel borders.
  args: ['--disable-background-networking', '--disable-gpu', '--disable-partial-raster'],
})
const page = await browser.newPage({
  deviceScaleFactor: 1.5,
  offline: true,
  serviceWorkers: 'block',
})
process.env.FL_PREVIEW_WIDTHS = await page.evaluate((fonts) => {
  const ctx = document.createElement('canvas').getContext('2d')
  ctx.font = '500 100px ' + fonts
  const letters = ['国', '한', '⌘', '→', '≈', '№']
  for (const [from, to] of [[32, 126], [160, 591], [1024, 1119], [8208, 8250]])
    for (let i = from; i <= to; i++) letters.push(String.fromCharCode(i))
  return JSON.stringify(Object.fromEntries(letters.map((c) => [c, ctx.measureText(c).width / 100])))
}, fonts)
const selected = process.argv.slice(2).filter((n) => !n.startsWith('--'))
process.env.FL_PREVIEW_SCENES = selected.join(',')
const scenes = execFileSync(process.env.PYTHON || 'python', ['tests/addon/preview.py'], {
  encoding: 'utf8',
  // All scenes in ten languages are 120 MB of text.
  maxBuffer: 400 * 1024 * 1024,
})
  .trim()
  .split(/\r?\n/)
  .map((line) => JSON.parse(line))
const listing = process.argv.includes('--listing')
const docs = process.argv.includes('--docs')
if (docs) assert.ok(!selected.length && !locales, 'Use the complete Full Art demo for docs')
const dir = 'test-results/addon'
mkdirSync(dir, { recursive: true })
const cache = new Map()
const spells = JSON.parse(readFileSync('art/manifest.json')).spells
const itemIcons = new Map(lootData.items.map((item) => [item[7], item[8]]))
// Sample.lua uses client file IDs. The mock C_Spell adds 12000 to a spell ID.
const samples = {
  135812: 133, 135846: 116, 135807: 2136, 236168: 1294728, 135907: 2061, 132223: 6603, 136189: 1752,
  132369: 75, 135953: 139, 136041: 5185, 135940: 17, 132219: 1766, 135894: 527,
  136192: 27869, 134417: 16666, 133730: 413685,
}
function asset(id) {
  if (cache.has(id)) return cache.get(id)
  let image
  if (typeof id === 'number' || id.startsWith('Interface\\Icons\\')) {
    const key = typeof id === 'string' ? id.split('\\').at(-1) :
      samples[id] ? spells[samples[id]] : itemIcons.get(id) || spells[id - 12000]
    const path = ['webp', 'png', 'jpg']
      .map((ext) => 'art/spell/' + key + '.' + ext)
      .find(existsSync)
    assert.ok(path, 'Missing demo icon ' + id)
    image =
      'data:image/' +
      (path.endsWith('.jpg') ? 'jpeg' : path.split('.').pop()) +
      ';base64,' +
      readFileSync(path).toString('base64')
  } else if (!id.startsWith('Interface\\AddOns\\ForeverLens\\')) {
    // The client's own art is not part of this repository.
    return
  } else {
    const key = id
      .split('\\')
      .at(-1)
      .replace(/\.tga$/i, '')
    assert.match(key, /^[A-Za-z0-9-]+$/)
    const raw = readFileSync('addon/ForeverLens/' + key + '.tga')
    const png = new PNG({ width: raw.readUInt16LE(12), height: raw.readUInt16LE(14) })
    assert.equal(raw.length, 18 + png.data.length)
    assert.deepEqual([...raw.subarray(16, 18)], [32, 0x28])
    for (let i = 0; i < png.data.length; i += 4) {
      png.data[i] = raw[i + 20]
      png.data[i + 1] = raw[i + 19]
      png.data[i + 2] = raw[i + 18]
      png.data[i + 3] = raw[i + 21]
    }
    image = 'data:image/png;base64,' + PNG.sync.write(png).toString('base64')
  }
  cache.set(id, image)
  return image
}

// The mock can't call the game's DressUpModel renderer. Feed the actual
// seventeen Lua slots to the desktop renderer for the published still.
const outfits = new Map()
async function dress(page, model) {
  const key = JSON.stringify([model.outfit, model.ranged, model.horde, model.stance, model.w, model.h])
  if (outfits.has(key)) return outfits.get(key)
  if (!outfits.size) {
    const { outputFiles } = await build({
      stdin: {
        contents: "export * from './src/fitting.ts'; export { renderer } from './src/fittingRender.ts'",
        resolveDir: process.cwd(),
      },
      bundle: true, format: 'iife', globalName: 'previewWardrobe', write: false,
    })
    await page.addScriptTag({ content: outputFiles[0].text })
    await page.evaluate((html) => document.head.insertAdjacentHTML('beforeend', html), fittingMarkup())
  }
  const image = await page.evaluate(async ({ outfit, horde, ranged, stance, w, h }) => {
    const { outfitKey, defaultModel, dressModel, initialView, renderer, framing, releasePlates } = previewWardrobe
    const canvas = document.createElement('canvas')
    canvas.width = 3 * w
    canvas.height = 3 * h
    const painter = renderer(canvas, true)
    try {
      const body = defaultModel('hunter/marksmanship', horde)
      const scene = await dressModel(outfitKey(outfit), body, ranged, new AbortController().signal)
      // Turn the crossbow toward the camera without covering the face.
      scene.move(420, stance)
      painter.install(scene)
      painter.paint(framing(scene, { ...initialView(), yaw: .62 }, canvas.width, canvas.height))
      return canvas.toDataURL()
    } finally {
      painter.dispose()
      releasePlates()
    }
  }, model)
  const pixels = PNG.sync.read(Buffer.from(image.split(',')[1], 'base64')).data
  let visible = 0
  for (let i = 3; i < pixels.length; i += 4) if (pixels[i] > 8) visible++
  assert.ok(visible * 4 > pixels.length * .06, 'Empty BiS model in the addon preview')
  outfits.set(key, image)
  return image
}

async function render({ objects, assets }) {
  const root = objects[0]
  const layers = ['BACKGROUND', 'BORDER', 'ARTWORK', 'OVERLAY', 'HIGHLIGHT']
  const byId = new Map()
  const rows = []
  const texts = []
  const stills = []
  const issues = []
  const images = {}
  await Promise.all(
    Object.entries(assets).map(async ([id, url]) => {
      const img = new Image()
      img.src = url
      await img.decode()
      images[id] = img
    }),
  )
  function paint(ctx, texture) {
    const img = images[texture.iconID]
    if (!img) return
    const [l, r, t, b] = texture.uv || [0, 1, 0, 1]
    ctx.drawImage(
      img,
      l * img.width,
      t * img.height,
      (r - l) * img.width,
      (b - t) * img.height,
      0,
      0,
      ctx.canvas.width,
      ctx.canvas.height,
    )
  }
  const rgb = (c) =>
    'rgba(' +
    c
      .slice(0, 3)
      .map((v) => Math.round(v * 255))
      .join(',') +
    ',' +
    (c[3] ?? 1) +
    ')'
  document.body.replaceChildren()
  for (const o of objects) {
    const parent = byId.get(o.parent)
    const scale = (parent?.scale ?? 1) * o.scale
    const alpha = (parent?.alpha ?? 1) * (o.alpha ?? 1)
    // A frame level set by the addon (popovers) outranks the nesting depth.
    const level = o.level ? Math.max(o.level, parent?.level ?? 0) : (parent?.level ?? 0) + (['text', 'texture'].includes(o.kind) ? 0 : 1)
    const x = parent ? parent.x + o.x * scale : 0
    const y = parent ? parent.y + o.y * scale : 0
    const w = o.w * scale,
      h = o.h * scale
    byId.set(o.id, { scale, alpha, level, x, y })
    if (o.itemID && alpha && h > 0 && w > 0) {
      // Shares of the picture with its caption.
      const wide = Math.ceil(root.w * root.scale), tall = Math.ceil(root.h * root.scale) + 34
      rows.push({ id: o.itemID, x: x / wide, y: y / tall, w: w / wide, h: h / tall })
    }
    if ((!o.text && o.kind !== 'texture' && !o.outfit) || !alpha || w <= 0 || h <= 0) continue
    if (
      x < -0.5 ||
      y < -0.5 ||
      x + w > root.w * root.scale + 0.5 ||
      y + h > root.h * root.scale + 0.5
    ) {
      issues.push(['outside', o.text || o.iconID, x, y, w, h])
    }
    const box = document.createElement('div')
    Object.assign(box.style, {
      left: x + 'px',
      top: y + 'px',
      width: w + 'px',
      height: h + 'px',
      opacity: alpha,
      zIndex: level * 100 + layers.indexOf(o.layer) * 16 + (o.sublevel || 0) + 9,
      background: !o.fill ? 'transparent' : o.grad && !o.iconID
        ? 'linear-gradient(' + (o.grad[0] ? 'to top' : 'to right') + ',' + rgb(o.grad.slice(1, 5)) + ',' + rgb(o.grad.slice(5, 9)) + ')'
        : rgb(o.fill),
    })
    if (o.text) {
      const span = document.createElement('span')
      const align = (o.align || 'LEFT').toLowerCase()
      span.textContent = o.text
      Object.assign(box.style, {
        textAlign: align,
        alignItems: o.valign === 'BOTTOM' ? 'flex-end' : o.valign === 'TOP' ? 'flex-start' : 'center',
        justifyContent: { left: 'start', center: 'center', right: 'end' }[align],
        fontSize: (o.size || 13) * scale + 'px',
        whiteSpace: o.wrap ? 'pre-wrap' : 'pre',
        color: o.color ? rgb(o.color) : 'white',
        textShadow: o.shadow ? scale + 'px ' + scale + 'px 0 rgba(0,0,0,' + o.shadow + ')' : 'none',
      })
      if (o.selected) span.style.background = rgb(o.selected)
      box.append(span)
      // Names from the game (members, spells, items) may be cut with an ellipsis; a tooltip carries the rest.
      // The client scrolls what is typed into the search field.
      if (!o.elide && o.kind !== 'EditBox') texts.push({ span, w, h })
    }
    if (o.iconID && images[o.iconID]) {
      const canvas = document.createElement('canvas')
      canvas.width = Math.ceil(w * devicePixelRatio)
      canvas.height = Math.ceil(h * devicePixelRatio)
      const ctx = canvas.getContext('2d', { willReadFrequently: true })
      paint(ctx, o)
      if (o.vertex) {
        const buf = ctx.getImageData(0, 0, canvas.width, canvas.height)
        for (let k = 0; k < buf.data.length; k++) buf.data[k] *= o.vertex[k % 4] ?? 1
        ctx.putImageData(buf, 0, 0)
      }
      if (o.grad) {
        const buf = ctx.getImageData(0, 0, canvas.width, canvas.height)
        const { width: cw, height: ch } = canvas
        for (let py = 0; py < ch; py++) for (let px = 0; px < cw; px++) {
          const f = o.grad[0] ? 1 - py / (ch - 1) : px / (cw - 1)
          const at = 4 * (py * cw + px)
          for (let k = 0; k < 4; k++) buf.data[at + k] *= o.grad[1 + k] + (o.grad[5 + k] - o.grad[1 + k]) * f
        }
        ctx.putImageData(buf, 0, 0)
        // Chrome gives a half pixel at the edge to the picture and only half of it to the veil
        // above. In the client both end on the same pixel.
        if (((x + w) * devicePixelRatio) % 1) ctx.clearRect(canvas.width - 1, 0, 1, canvas.height)
      }
      if (o.desaturated) box.style.filter = 'grayscale(1)'
      // Chrome gives every canvas a layer of its own and then draws the boxes below it half a
      // pixel off, which leaves a stray line under a card. A still picture has none.
      const still = new Image()
      still.src = canvas.toDataURL()
      stills.push(still.decode())
      box.append(still)
    }
    document.body.append(box)
  }
  await Promise.all([document.fonts.ready, ...stills])
  for (const { span, w, h } of texts) {
    if (span.scrollWidth > w + 1.5 || span.scrollHeight > h + 1.5)
      issues.push([
        'clipped',
        span.textContent,
        Math.ceil(span.scrollWidth - w),
        Math.ceil(span.scrollHeight - h),
      ])
  }
  return { issues, rows }
}

try {
  await page.setContent(
    '<!doctype html><html lang="zh-CN"><style>' +
      'body{margin:0;background:#141418;font:500 13px/1.2 ' + fonts + '}' +
      'div{position:absolute;display:flex;align-items:center;overflow:hidden}img{width:100%;height:100%}' +
      'span{max-width:100%;overflow:hidden;text-overflow:ellipsis}</style><body></body></html>',
  )
  // The caption for pictures that stand alone, such as those on store pages. The glance
  // card is a third as wide as the panel, so its caption keeps to the label.
  const label = (lang, width, height) =>
    page.evaluate(({ lang, width, height }) => {
      const footer = document.createElement('footer')
      footer.style.cssText = 'position:absolute;top:' + height + 'px;width:' + width +
        'px;box-sizing:border-box;line-height:34px;padding:0 20px;background:#19191e;color:#e7e1ee;font-size:13px'
      const label = lang === 'zhTW' ? '離線預覽' : lang === 'zh' ? '离线预览' : 'Offline preview'
      footer.textContent = width < 700
        ? 'ForeverLens   /   ' + label
        : lang === 'zhTW'
          ? 'ForeverLens   /   離線預覽 · 完整美術與示範資料，實際畫面以遊戲為準。'
          : lang === 'zh'
            ? 'ForeverLens   /   离线预览 · 完整美术与演示数据，实际画面以游戏为准。'
            : 'ForeverLens   /   Offline preview with full artwork and sample data. In-game rendering may vary.'
      document.body.append(footer)
      if (footer.offsetHeight > 34) throw Error('Preview caption wraps onto the addon')
    }, { lang, width, height })
  // One view for every scene, with a strip below it for the caption. A picture taken right after
  // a change of size can come out in repeated tiles.
  const edge = (side) => Math.max(...scenes.map(({ objects: [root] }) => Math.ceil(root[side] * root.scale)))
  await page.setViewportSize({ width: edge('w'), height: edge('h') + 34 })
  const issues = []
  let count = 0
  for (const { name, objects } of scenes) {
    if (selected.length && !selected.includes(name)) continue
    const { w, h, scale } = objects[0]
    const width = Math.ceil(w * scale)
    const height = Math.ceil(h * scale)
    const clip = { x: 0, y: 0, width, height: height + 34 }
    const assets = {}
    for (const o of objects) {
      if (o.iconID != null && asset(o.iconID)) assets[o.iconID] = asset(o.iconID)
      if (o.outfit) {
        o.iconID = 'dressed'
        assets.dressed = await dress(page, o)
      }
    }
    if (name.endsWith('-best')) assert.ok(assets.dressed, 'Missing DressUpModel frame')
    const { issues: errors, rows } = await page.evaluate(render, { objects, assets })
    if (errors.length) issues.push({ name, errors })
    const [lang, theme, scene] = name.split('-')
    if (listing) await label(lang, width, height)
    await page.screenshot({ path: dir + '/' + name + '.png', clip: listing ? clip : { ...clip, height } })
    const locale = { zh: 'zh-CN', zhTW: 'zh-TW', en: 'en' }[lang]
    if (listing && locale && scene === 'loot' && theme === 'dark') {
      // Anchor the local viewer to the actual item buttons in the extracted
      // addon. Keep the PNG used for submission untouched.
      const items = bossLoot(1084, locale)
      // Two columns, read left to right and then down.
      const active = rows.sort((a, b) => a.y - b.y || a.x - b.x)
      assert.deepEqual(active.map((row) => row.id), items.slice(0, active.length).map((item) => item.id))
      assert.ok(active.length >= 10, name)
      const details = active.flatMap((rect) => {
        const item = items.find((v) => v.id === rect.id)
        const lines = lootDetails(item, locale)
        // A regional name nobody has verified yet comes from the game client. Offline there is none to compare.
        assert.ok(item.original || objects.some((node) => node.text === item.name), name + ' ' + item.id)
        return item.level && lines.length ? [{ ...rect, name: item.name, level: item.level, slot: item.slot, lines }] : []
      })
      assert.ok(details.length >= 7, name)
      writeFileSync(dir + '/' + name + '.json', JSON.stringify(details))
    }
    if (docs && theme === 'dark') {
      if (scene === 'overview')
        copyFileSync(dir + '/' + name + '.png', 'docs/screenshots/addon-' + lang + '.png')
      const picture = { intro: 'start', home: 'home', listempty: 'empty', settings: scene, spirits: scene, evening: 'fights', personal: 'mana', spawns: 'enemies', deaths: scene, guide: scene, loot: scene, best: scene, talents: scene }[scene]
      if (picture) {
        await label(lang, width, height)
        await page.screenshot({ path: `docs/screenshots/addon-${picture}-${lang}.png`, clip })
      }
    }
    count++
  }
  assert.equal(count, selected.length || scenes.length)
  assert.deepEqual(
    issues,
    [],
    'Check Lua frame bounds and estimated text clipping: ' + JSON.stringify(issues),
  )
  console.log('PASS', count, 'offline Lua previews in', dir)
} finally {
  await browser.close()
}
