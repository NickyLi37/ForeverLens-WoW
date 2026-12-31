import test from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'

const read = (file) => readFileSync(file, 'utf8')
const files = (dir, ending) =>
  readdirSync(dir, { recursive: true }).map(String).filter((f) => ending.test(f)).map((f) => join(dir, f))
// Older entries of the changelog keep the words of their time.
const newest = () => {
  const text = read('CHANGELOG.md')
  const start = text.indexOf('\n## ')
  return text.slice(start, text.indexOf('\n## ', start + 4))
}
const guides = [
  ...['README.md', 'README.zh-CN.md', 'TESTING.md', 'SECURITY.md'].map((f) => [f, read(f)]),
  ...files('docs', /\.md$/).map((f) => [f, read(f)]),
  ['CHANGELOG.md', newest()],
]

test('插件首页、引导、记录、荒野之灵和设置各有独立的中英文预览', () => {
  const previews = []
  for (const [lang, file] of [['zh', 'README.zh-CN.md'], ['en', 'README.md']]) {
    const doc = read(file)
    for (const view of ['home', 'start', 'empty', 'fights', 'settings', 'spirits']) {
      const path = 'docs/screenshots/addon-' + view + '-' + lang + '.png'
      assert.ok(doc.includes('](' + path + ')'), path)
      const png = readFileSync(path)
      assert.equal(png.readUInt32BE(16), 1356, path)
      assert.equal(png.readUInt32BE(20), 903, path)
      assert.ok(!previews.some((other) => png.equals(other)), path)
      previews.push(png)
    }
  }
})

test('文档和界面用同一套词', () => {
  const retired = [
    [/灭团|灭完团/, '未击杀 or 团灭'],
    [/场次列表/, '战斗列表'],
    [/五秒回蓝|五回装备/, '每 5 秒回蓝'],
    [/自然恢复/, '自然回复'],
    [/勾选禁用/, '取消勾选'],
    [/释放内存|free memory/, 'only say when it is loaded'],
    [/符合(?:国服|官方|.{0,12}(?:公告|总则))/, 'state facts, no verdict'],
    [/像 WCL|WCL-style/, 'no comparison with an upload site'],
  ]
  const found = []
  for (const [file, text] of guides) for (const [word, instead] of retired) {
    const hit = text.match(word)
    if (hit) found.push(`${file}: ${hit[0]} (write ${instead})`)
  }
  for (const file of [...files('addon', /\.lua$/), ...files('src', /\.tsx?$/)]) {
    // The search accepts what players type.
    if (/evidence\.ts$|Locales\.lua$|(?:Guides|Loot|Gear\w*|BestData|ItemTips|TalentData|Odds)\.lua$/.test(file)) continue
    const hit = read(file).match(/灭团|场次列表/)
    if (hit) found.push(`${file}: ${hit[0]}`)
  }
  assert.deepEqual(found, [])
})

test('文档引用的按钮和页面名都在界面上', () => {
  const shown = [
    ...files('addon', /\.lua$/), ...files('src', /\.(?:tsx?|json)$/), ...files('desktop', /\.cjs$/),
  ].map(read).join('\n')
  // Words of the game client, of the forum thread, of Windows and of macOS, and the names 1.3.2 had.
  const foreign = [
    '选项 > 高级选项 > 伤害统计', '启用伤害统计', '编辑模式', '可见性', '获取渠道', '应用程序', '名-姓', '日志与快捷键',
    'Logs & shortcuts', 'Windows Installer', '更多信息', '仍要运行', 'More info', 'Run anyway',
  ]
  const known = (part) => shown.includes(part) || /(^| )N( |$)/.test(part) && shown.includes(part.replace(/N/, '%d')) ||
    /N/.test(part) && part.split('N').every((side) => shown.includes(side.trim()))
  const missing = []
  for (const [file, text] of guides) {
    if (!/README|ADDON\.md|CHANGELOG/.test(file)) continue
    const names = [...text.matchAll(/「([^「」\n]{2,40})」/g)]
    // English names of controls are bold. Bold at the start of a line is a heading, and so is bold on its own.
    if (!/ADDON\.md/.test(file)) names.push(...[...text.matchAll(/(?<=\w[ ,(]+)\*\*([A-Z][^*\n]{2,40}?)[.,]?\*\*/g)])
    for (const [, name] of names)
      if (!foreign.includes(name) && !name.split(/\s+[→/]\s+/).every((part) => foreign.includes(part) || known(part)))
        missing.push(`${file}: ${name}`)
  }
  assert.deepEqual([...new Set(missing)], [])
})

test('还没上架的两个平台各有一份问询模板', () => {
  // scripts/submission.py counts them, and scripts/listing.html shows them in this order.
  const asked = [...read('docs/CHINA.md').matchAll(/^> (.+)$/gm)].map(([, text]) => text.match(/黑盒工坊|网易 DD/)?.[0])
  assert.deepEqual(asked, ['黑盒工坊', '网易 DD'])
})

test('文档里的相对链接都指向现有的文件和标题', () => {
  // The way GitHub makes an anchor from a heading.
  const anchors = (text) => [...text.matchAll(/^#{1,6} +(.+)$/gm)].map(([, title]) =>
    title.trim().toLowerCase().replace(/[^\p{L}\p{N}\p{M} _-]/gu, '').replace(/ /g, '-'))
  const broken = []
  for (const [file, text] of [...guides, ['CONTRIBUTING.md', read('CONTRIBUTING.md')]])
    for (const [, link] of text.matchAll(/\]\(([^)\s]+)\)/g)) {
      if (/^(?:https?|mailto):/.test(link)) continue
      const [path, anchor] = decodeURIComponent(link).split('#')
      const target = path ? join(dirname(file), path) : file
      if (!existsSync(target)) broken.push(`${file}: ${link}`)
      else if (anchor && /\.md$/.test(target) && !anchors(read(target)).includes(anchor)) broken.push(`${file}: ${link}`)
    }
  assert.deepEqual(broken, [])
})

test('加粗的字在 GitHub 上真的是粗体', () => {
  // Bold does not end between a full stop inside it and a letter after it: 「**写完。**接着」.
  const mark = /[\p{P}\p{S}]/u
  const broken = []
  for (const [file, text] of guides)
    for (const line of text.replace(/^```[^]*?^```/gm, '').split('\n')) {
      const plain = line.replace(/`[^`]*`/g, (code) => 'x'.repeat(code.length))
      for (const [i, { index }] of [...plain.matchAll(/(?<!\*)\*\*(?!\*)/g)].entries()) {
        const [before, after] = [plain[index - 1] ?? ' ', plain[index + 2] ?? ' ']
        const [inside, outside] = i % 2 ? [before, after] : [after, before]
        if (inside.trim() && (!mark.test(inside) || !outside.trim() || mark.test(outside))) continue
        broken.push(file + ': ' + line.slice(Math.max(0, index - 20), index + 20))
      }
    }
  assert.deepEqual(broken, [])
})
