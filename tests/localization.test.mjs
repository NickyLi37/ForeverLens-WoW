import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile, readdir } from 'node:fs/promises'
import { catalog, identifyBoss, zoneArtKey } from '../src/catalog.ts'
import { homeData, homeSearch } from '../src/homeData.ts'
import { bossNames, zoneNames, clients, taiwan } from '../src/clientNames.ts'
import { abilityName, abilityMatch } from '../src/abilityNames.ts'
import { matchesSupply } from '../src/supplies.ts'
import { suppliesTable, supplyName } from '../src/supplyReport.ts'
import { currentLocale, languageChoice, preferences, resolveLocale, setFightLocale, t } from '../src/locale.ts'
import { localeLua, phrases, tacticsLua } from '../scripts/addon-locales.mjs'
import { traditional } from '../src/traditional.ts'
import { parseLog } from '../src/parser.ts'
import { raidLog } from './fixture.ts'
import { guideLua } from '../src/addonGuides.ts'
import { stamped } from '../src/addonBest.ts'
import pkg from '../package.json' with { type: 'json' }
import { guides, guideDate } from '../src/guidebook.ts'
import { raidBriefs } from '../src/raidBriefs.ts'
import { tips } from '../src/evidence.ts'

test('语言偏好按系统候选顺序选择，脚本优先于地区，允许手动覆盖和回退', () => {
  for (const [tag, language] of [
    ['zh', 'zh-CN'], ['zhCN', 'zh-CN'], ['zh-Hans-HK','zh-CN'], ['zh-SG','zh-CN'],
    ['zhTW', 'zh-TW'], ['zh-Hant-CN', 'zh-TW'], ['zh_HK','zh-TW'], ['zh-MO','zh-TW'],
    ['esMX', 'en'], ['enUS', 'en'], ['en-GB', 'en'], ['de-DE', 'en'], ['it-IT', 'en'],
  ]) assert.equal(resolveLocale('auto', [tag]), language)
  assert.equal(resolveLocale('auto', ['ko-KR','zh-Hant','en-US']), 'zh-TW')
  assert.equal(resolveLocale('auto', ['en-US','zh-CN']), 'en')
  assert.equal(resolveLocale('zh-CN', ['en-US']), 'zh-CN')
  assert.equal(resolveLocale(languageChoice(null), []), 'en')
  assert.equal(languageChoice('zh-Hack'), 'auto')
})

test('繁中转换只处理展示文字，玩家名、原始记录与编号保持不变', () => {
  const f = parseLog(raidLog(), 'example.txt').fights[0]
  const player = f.actors.find((a) => a.kind === 'player')
  player.name = '小猎人-风之谷'
  const before = JSON.stringify(f)
  try {
    setFightLocale(f)
    preferences('zh-TW', true)
    assert.equal(currentLocale(), 'zh-TW')
    assert.equal(t(player.name), player.name)
    assert.equal(t('小猎人-风之谷 阵亡'), '小猎人-风之谷 陣亡')
    assert.equal(t('小猎人 · 伤害'), '小猎人 · 傷害')
    assert.equal(t('快捷键'), '快速鍵')
    assert.equal(t('海加尔峰'), '海加爾山之巔')
    assert.equal(t('深穴'), '地深獸穴')
    assert.equal(t('德利纳尔·歌木'), '德萊納‧歌木')
    assert.equal(t('高级战斗日志'), '進階戰鬥紀錄')
    assert.equal(traditional('火球术 #133'), '火球術 #133')
    assert.equal(traditional('准备换坦，瞄准镜'), '準備換坦，瞄準鏡')
    assert.equal(traditional('储存、删除、程序坞、庞大的缰绳'), '儲存、刪除、程式塢、龐大的韁繩')
    assert.equal(traditional('周期伤害，防御技能'), '週期傷害，防禦技能')
    assert.equal(traditional('重启游戏'), '重啟遊戲')
    // An interrupt is a 中斷 there, so a cast that ends for another reason needs a word of its own.
    assert.equal(traditional('被打断，取消或中断'), '被中斷，取消或中止')
    assert.match(tips(f, {}, '精煉藥劑'), /合剂|精煉藥劑/)
    assert.equal(JSON.stringify(f), before)
  } finally {
    setFightLocale()
    preferences(false, false)
  }
})

test('繁中攻略没有漏转的字，也不把敌人刷新写成重新整理页面', () => {
  assert.doesNotMatch(traditional(JSON.stringify(guides)), /准|重新整理/)
})

test('繁中攻略里单独提到的首领，用的是繁中客户端的名字', () => {
  const said = traditional(JSON.stringify([guides, raidBriefs]))
  for (const [id, part] of [[3342, '阿萊洛'], [3340, '席兒維絲翠'], [3340, '暴風怨靈'], [3322, '骨鼻'], [3411, '維多']]) {
    assert.ok(taiwan.bosses[id].includes(part), part)
    assert.ok(said.includes(part), part)
  }
  assert.doesNotMatch(said, /阿拉羅|希爾維斯翠絲|風暴怨靈|白骨之吻|維克多/)
})

test('繁中界面没有半简半繁的字，「記錄」作动词、「紀錄」作名词', async () => {
  // Characters of Traditional Chinese, from the table every browser and Node has.
  const big5 = new TextDecoder('big5'), known = new Set()
  for (let a = 0xa4; a <= 0xf9; a++) for (let b = 0x40; b <= 0xfe; b++) known.add(big5.decode(Uint8Array.of(a, b)))
  const files = (await readdir('src', { recursive: true })).filter((file) => /\.tsx?$/.test(file))
  const texts = (await phrases()).map(([cn]) => cn)
  for (const file of files) {
    const source = (await readFile('src/' + file, 'utf8')).replace(/^\s*\/\/.*$/gm, '')
    texts.push(...source.match(/[^\s'"`<>{}]*[\u3400-\u9fff][^'"`<>{}\n]*/g) || [])
  }
  assert.ok(texts.length > 3000)
  // A range in a regular expression is not a text.
  for (const text of new Set(texts.filter((text) => !text.includes('\u3400')))) {
    const shown = traditional(text)
    const left = shown.match(/[\u3400-\u9fff]/g)?.filter((c) => !known.has(c)) || []
    // These exist in both scripts, but not in these words.
    left.push(...shown.match(/荐|[計策規]划|模塊|[未只再]紀錄|紀錄到|紀錄者|自動紀錄|記錄檔紀錄/g) || [])
    assert.deepEqual(left, [], shown)
  }
})

test('简繁英合剂名称与口语别名可互查，CSV 仍以同一 ID、时间和玩家原名为准', () => {
  const id = 1293741
  const names = ['自然侵攻合剂', '自然侵略精煉藥劑', 'Flask of Natural Aggression']
  const namesAndAliases = [...names, '自然轻功合剂', '自然輕功合劑', '#1293741']
  for (const spell of names) {
    const event = { spell, spellId: id }
    for (const q of namesAndAliases) {
      assert.equal(matchesSupply(id, q), true, q)
      assert.equal(abilityMatch(event, q), true, q)
    }
    for (const [index, language] of ['zh-CN','zh-TW','en'].entries()) {
      try {
        preferences(language, false)
        assert.equal(abilityName(spell, id), names[index])
        assert.equal(supplyName(id, language === 'en'), names[index])
      } finally {
        preferences(false, false)
      }
    }
  }
  assert.equal(abilityMatch({spell:'近战攻击',spellId:6603}, '自然轻功合剂'), false)
  const actor = { id:'fixture', opening:{} }
  const use = { who:actor.id, id, kind:'flask', evidence:'prep', t:-53.076 }
  try {
    preferences('zh-TW',false)
    const [header,row] = suppliesTable([{ actor, buffs:[], uses:[use] }], [use], () => '小猎人', false)
    assert.equal(header[0], '成員')
    assert.equal(row[0], '小猎人')
    assert.ok(row.includes(-53.076) && row.includes(id) && row.includes(names[1]))
  } finally {
    preferences(false,false)
  }
})

test('267 个首领与 32 个副本分区按八种新增客户端名称搜索并匹配', () => {
  const home = homeData([])
  assert.equal(clients.length, 8)
  for (const boss of catalog) {
    const id = boss.encounter
    assert.equal(bossNames(id).length, clients.length)
    for (const name of bossNames(id)) {
      const input = { encounter:0, name, mapId:boss.mapId, result:'wipe' }
      assert.equal(identifyBoss(input), boss, name)
      assert.ok(homeSearch(home,name).some((x) => x.boss === boss), name)
      assert.equal(identifyBoss({...input, result:'pack'}), undefined)
    }
    const key = zoneArtKey(boss.zone)
    assert.equal(zoneNames(key).length, clients.length)
    for (const alias of zoneNames(key)) assert.equal(zoneArtKey(alias), key, alias)
  }
})

test('插件各语种覆盖有效界面字串和客户端目录，生成结果可复现', async () => {
  const keys = new Set((await phrases()).map(([, en]) => en))
  assert.ok(keys.size >= 270)
  for (const code of ['deDE','esES','frFR','koKR','ptBR','ruRU']) {
    const ui = JSON.parse(await readFile('src/locales/' + code + '.json', 'utf8'))
    assert.deepEqual(new Set(Object.keys(ui)), keys, code)
  }
  const mx = JSON.parse(await readFile('src/locales/esMX.json', 'utf8'))
  assert.equal(mx.Dungeons, 'Calabozos')
  for (const key of Object.keys(mx)) assert.ok(keys.has(key), key)
  const lua = await localeLua()
  assert.equal(lua, await readFile('addon/ForeverLens/Locales.lua','utf8'))
  const guide = await readFile('addon/ForeverLens_Journal/Guides.lua','utf8')
  assert.equal(guide, stamped('ForeverLens_Journal', pkg.addonVersion,
    guideLua(catalog.map((c) => c.encounter), guides, guideDate) + (await tacticsLua())))
})

test('复盘助手拒绝请求时，英文界面不夹中文', async () => {
  const source = await readFile(new URL('../desktop/assistant.cjs', import.meta.url), 'utf8')
  // What the assistant says in one language only. The rest brings its own English.
  const said = [...source.matchAll(/throw Error\('([^']*[\u3400-\u9fff][^']*)'\)/g)].map(([, text]) => text)
  assert.ok(said.length >= 9)
  try {
    preferences('en', false)
    for (const text of said) assert.doesNotMatch(t(text), /[\u3400-\u9fff]/, text)
  } finally {
    preferences('zh-CN', false)
  }
})

test('发到聊天的应对建议在每种语言里都放得进客户端的一行（255 字节）', async () => {
  const said = (await phrases()).filter(([, , file]) => file === 'Review.lua')
  // The cards of the guide answer in Chinese and English only.
  const cards = Object.values(guides).flatMap((g) => (g.mechanics || []).filter((m) => m.ids?.length).map((m) => m.how))
  assert.ok(said.length > 40 && cards.length > 40)
  const spoken = { zhCN: [...said, ...cards].map(([cn]) => cn), enUS: [...said, ...cards].map(([, en]) => en) }
  for (const [, code, block] of (await localeLua()).matchAll(/^if code == "(\w+)" then\n {4}words = \{\n([\s\S]*?)\n {4}\}/gm)) {
    const words = new Map(
      [...block.matchAll(/^ +\[(".*?")\] = (".*"),$/gm)].map(([, key, value]) => [JSON.parse(key), JSON.parse(value)]),
    )
    spoken[code] = code === 'zhTW' ? spoken.zhCN.map((line) => words.get(line) ?? line) : said.map(([, en]) => words.get(en) ?? en)
  }
  assert.equal(Object.keys(spoken).length, 10)
  for (const [code, lines] of Object.entries(spoken))
    assert.deepEqual(lines.filter((line) => Buffer.byteLength(line) > 255), [], code)
})
