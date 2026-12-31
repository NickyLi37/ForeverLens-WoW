import test from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { boards } from '../design/index.mjs'

const read = (file) => readFileSync(file, 'utf8')
const files = (dir, ending) =>
  readdirSync(dir, { recursive: true }).map(String).filter((f) => ending.test(f)).map((f) => join(dir, f))
const guide = 'design/README.md'
const rules = read('docs/DESIGN.md')
const sheet = read('src/tokens.css')
const value = (name) => new RegExp('^ {2}--' + name + ': ([^;]+);', 'm').exec(sheet)?.[1]
/** The rows of the tables in a part of a document, each as its cells. */
const rows = (text) => text.split('\n').filter((line) => line.startsWith('|') && !line.startsWith('|--'))
  .map((line) => line.split('|').slice(1, -1).map((cell) => cell.trim()))
const chapter = (title) => rules.split(/^(?=## )/m).find((part) => part.startsWith('## ' + title + '\n'))

test('每张画板都画得出内容，编号不重复', () => {
  assert.equal(new Set(boards.map(({ id }) => id)).size, boards.length)
  for (const { file, id, title, w, h, body } of boards) {
    assert.match(id, /^[ads]\d-[a-z]+(?:-[a-z]+)*$/)
    assert.equal(id[0], file[0], id + ' is in ' + file)
    assert.ok(title && w > 0 && (h === undefined || h > 0), id)
    // A value that is missing would stand on the picture as one of these words.
    assert.doesNotMatch(body(), /undefined|NaN|\[object/, id)
  }
})

test('每张画板有一张图，每张图有一张画板', () => {
  assert.deepEqual(readdirSync('design/shots').sort(), boards.map(({ id }) => id + '.webp').sort())
})

test('画板说明列出每张画板，写到的文件都在', () => {
  const text = read(guide)
  const listed = rows(text).filter(([picture]) => picture.includes('shots/'))
  const named = listed.map(([, name]) => /^`([\w-]+)`<br>./.exec(name)?.[1])
  assert.deepEqual([...named].sort(), boards.map(({ id }) => id).sort())
  for (const [i, [picture, , code, state]] of listed.entries()) {
    const file = 'shots/' + named[i] + '.webp'
    assert.ok(picture.includes('src="' + file + '"') && picture.endsWith('](' + file + ')'), file)
    assert.match(picture, /alt="[^"]+"/, file)
    assert.ok(/\]\(\.\.\/(?:addon|src)\//.test(code) && state, file)
  }
  for (const [, link] of text.matchAll(/\]\(([^)\s]+)\)/g))
    assert.ok(existsSync(join(dirname(guide), link)), guide + ': ' + link)
})

test('画板和设计规范里没有本机路径，网址只有插件给玩家的两个', () => {
  const known = [...read('addon/ForeverLens/Links.lua').matchAll(/"(https:[^"]+)"/g)].map(([, url]) => url)
  assert.equal(known.length, 2)
  const texts = [...files('design', /\.(?:mjs|md)$/), 'docs/DESIGN.md'].map((file) => [file, read(file)])
  for (const [file, text] of [...texts, ...boards.map(({ id, body }) => [id, body()])]) {
    assert.doesNotMatch(text, /\/(?:Users|home|private|tmp|var)\/|\b[A-Z]:\\|file:\/\//, file)
    // An icon names the standard it is written in. That is no address.
    const rest = text.replaceAll('http://www.w3.org/2000/svg', '')
    for (const [url] of rest.matchAll(/(?:https?:)?\/\/\w[^\s"'`<)]*/g))
      assert.ok(known.includes(url), file + ': ' + url)
  }
  for (const url of known) assert.ok(chapter('隐私与分享').includes('`' + url + '`'), url)
})

// The client has one face in one weight, and draws Chinese below 13 px too small to read.
test('插件的画板只用客户端画得出的文字', () => {
  const sizes = new Set()
  for (const { id, body } of boards.filter(({ id }) => id[0] === 'a')) {
    const markup = body()
    assert.doesNotMatch(markup, /font-weight:(?!400)|blur\(|mask/, id)
    for (const [, size, text] of markup.matchAll(/font-size:(\d+)px[^>]*>([^<]*)/g)) {
      sizes.add(+size)
      // The mark behind the player's own name is the one exception.
      if (+size < 13) assert.doesNotMatch(text.replace(/^我$/, ''), /\p{Script=Han}/u, id + ': ' + text)
    }
  }
  assert.deepEqual([...sizes].sort((a, b) => a - b), [11, 13, 14, 16, 19, 26])
})

test('设计规范写的颜色和尺寸就是代码里的', () => {
  const theme = read('addon/ForeverLens/Theme.lua')
  const palette = (name) => new RegExp('^ +' + name + ' = \\{(.+)\\}', 'm').exec(theme)[1]
  const dark = palette('dark'), light = palette('light')
  const long = (hex) => (hex.length === 4 ? hex.replace(/[\da-f]/g, '$&$&') : hex)
  let colours = 0
  for (const cells of rows(chapter('颜色'))) {
    const at = cells.findIndex((cell) => /^`--[\w-]+`$/.test(cell))
    if (at < 0) continue
    const [name, key, ...shades] = cells.slice(at).map((cell) => cell.replaceAll('`', ''))
    assert.equal(value(name.slice(2)), 'light-dark(' + shades[1] + ', ' + shades[0] + ')', name)
    colours++
    if (key === '—') continue
    for (const [set, shade] of [[dark, shades[0]], [light, shades[1]]])
      assert.ok(set.includes(key + '="' + long(shade).slice(1) + '"'), key + ' in Theme.lua')
  }
  assert.ok(colours > 20)
  // In a table as | `--type-13` | 13 |, in a sentence as `--strong` 650 or `--space-1`（2）.
  const sizes = [...rules.matchAll(/`--([\w-]+)`(?: \| | |（)(\d+)(?![\d.%])/g)]
  for (const [, name, size] of sizes) assert.equal(parseInt(value(name)), +size, name)
  // None of them is left out.
  const scales = (found) =>
    found.map(([, name]) => name).filter((name) => /^(?:type|control|radius)-/.test(name)).sort()
  assert.deepEqual(scales(sizes), scales([...sheet.matchAll(/^ {2}--([\w-]+): \d+px;/gm)]))
})

test('设计规范里的每个词都在界面上，中文和英文各说一次', () => {
  // What the pages themselves say, without the tables of guides, items and other languages.
  const folders = /[\\/](?:gear|guides|locales)[\\/]/
  const tables = /(?:Catalog|Locales|Guides|Loot|Gear\w*|BestData|\w+Tips|TalentData)\.lua$/
  const shown = [
    ...files('addon', /\.lua$/), ...files('src', /\.tsx?$/), 'src/en.json', ...files('desktop', /\.cjs$/),
  ].filter((file) => !folders.test(file) && !tables.test(file)).map(read).join('\n').replaceAll('<wbr />', '')
  // N and M stand for a number. "Gap" is not said by "Gaps".
  const said = (words) => words.split(/\b[NM]\b/).every((part) => {
    const word = part.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    return new RegExp('(?<![A-Za-z])' + word + '(?![A-Za-z])').test(shown)
  })
  const missing = []
  const seen = new Set()
  for (const [chinese, english] of rows(chapter('用词'))) {
    if (chinese === '中文') continue
    assert.ok(!seen.has(chinese), 'Twice: ' + chinese)
    seen.add(chinese)
    for (const word of [chinese, ...english.split(' · ')]) if (!said(word)) missing.push(word)
  }
  assert.ok(seen.size > 100)
  assert.deepEqual(missing, [])
})

// The ways to show what is chosen stand in src/choice.css and nowhere else.
const chosen = /\[aria-(?:pressed|selected|checked)=['"]?true['"]?\]|\[aria-current(?!=['"]?false)[^\]]*\]|\[data-(?:on|active)\b[^\]]*\]|\.(?:on|active|selected|chosen|current|is-selected|is-unit-on)(?![\w-])/
const look = /(?:^|;)\s*(?:color|background(?:-color|-image)?|border(?:-[a-z]+)*|box-shadow|outline(?:-color)?|font-weight|font|opacity|filter|text-decoration(?:-[a-z]+)*)\s*:/
/** Each rule of a sheet that gives a chosen item colours, edges or weight of its own. */
const ownChoices = (css) => {
  const found = []
  for (const [, selectors, body] of css.replace(/\/\*[^]*?\*\//g, '').matchAll(/([^{};]+)\{([^{}]*)\}/g)) {
    // What a rule says about everything that is not chosen is no look of the chosen.
    const plain = selectors.replace(/:not\([^()]*(?:\([^()]*\)[^()]*)*\)/g, '').trim().replace(/\s+/g, ' ')
    if (chosen.test(plain) && look.test(body)) found.push(plain)
  }
  return found
}
const styles = files('src', /\.css$/).filter((file) => !/[\\/]tokens\.css$/.test(file))
test('字重只有三档，页面不写别的数值', () => {
  for (const file of styles)
    assert.deepEqual(
      [...read(file).matchAll(/(?:font-weight|[^-]font):\s*([1-9]\d\d|bold(?:er)?|lighter)\b/g)]
        .map(([, weight]) => weight).filter((weight) => weight !== '400'),
      [], file)
})
test('链接是紫色，悬停也不变成金色', () => {
  assert.match(/\.fl-link \{([^}]*)\}/.exec(read('src/choice.css'))[1], /color: var\(--accent\)/)
  for (const file of styles)
    for (const [, selectors, body] of read(file).replace(/\/\*[^]*?\*\//g, '').matchAll(/([^{};]+)\{([^{}]*)\}/g)) {
      const where = file + ': ' + selectors.trim()
      if (/:hover/.test(selectors)) assert.doesNotMatch(body, /(?:^|[^-])(?:color|border-color|outline-color):\s*var\(--(?:art-)?gold\)/, where)
      if (/\.fl-link\b/.test(selectors.replace(/:not\([^)]*\)/g, '')) && !file.endsWith('choice.css')) assert.doesNotMatch(body, /(?:^|[^-])color:/, where)
    }
})
test('选中只有三种样子，写在 choice.css，页面不另写', () => {
  assert.deepEqual(ownChoices(".a button[aria-pressed='true'] { color: red }").length, 1)
  assert.deepEqual(ownChoices(".a :is(.b, [aria-current='page']) i { margin: 0; background: none }").length, 1)
  assert.deepEqual(ownChoices(".a:not([aria-pressed='true']):hover { color: red } .b[data-on] { z-index: 2 }"), [])
  for (const name of ['fl-switch', 'fl-filter', 'fl-pick', 'fl-row', 'fl-tabs'])
    assert.ok(read('src/choice.css').includes('.' + name) && rules.includes('`.' + name + '`'), name)
  const own = styles
    .filter((file) => !/[\\/]choice\.css$/.test(file))
    .flatMap((file) => ownChoices(read(file)))
  // A mark on a chart, in a tree of talents or on a picture has no ground of its own to colour, so
  // it gets a ring in violet. The update in the tool bar is at work, not chosen.
  assert.deepEqual(own.sort(), [
    ".live-bar .new-version, .live-bar .desktop-update.active",
    ".mana-use[aria-pressed='true'] img",
    ".plan-grid button[aria-current='step'], .plan-order ol button[aria-current='step']",
    ".su-track button:is(:focus-visible, :hover, [aria-pressed='true']) i",
    ".zone-card[aria-pressed='true']::after",
  ])
})
