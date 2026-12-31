import { test } from 'node:test'
import assert from 'node:assert/strict'
import { exportRoster, roster } from '../src/analysis.ts'
import { catalog } from '../src/catalog.ts'
import { conclusion } from '../src/conclusion.ts'
import { addEncounterNames, preferences, type Locale } from '../src/locale.ts'
import type { Fight } from '../src/model.ts'
import { nightReport, nights } from '../src/night.ts'
import { parseLog } from '../src/parser.ts'
import { deathPicture } from '../src/pictureDeath.ts'
import { margin, Sheet, wide, type Mark, type Picture, type Ruler } from '../src/pictureKit.ts'
import { nightPicture, supportOf } from '../src/pictureNight.ts'
import { wipePicture } from '../src/pictureWipe.ts'
import { adviceText, reviewFight } from '../src/reviewRules.ts'
import { fallenLog, lastStandLog, laterLog, loneLog, nightLog, raidLog, summitLog } from './fixture.ts'

addEncounterNames(catalog)
const locales: Locale[] = ['zh-CN', 'zh-TW', 'en']
// Without a canvas: a Chinese character is as wide as it is high, a letter about half of that.
const em = (c: string) =>
  /[⺀-鿿豈-﫿＀-￯]/.test(c) ? 1 : /[ .,:;'’·|!()ijlftr/-]/.test(c) ? 0.31 : /[mwMW%]/.test(c) ? 0.85 : /[A-Z0-9]/.test(c) ? 0.62 : 0.54
const ruler: Ruler = (text, size, weight) =>
  [...text].reduce((w, c) => w + size * em(c), 0) * (weight > 500 ? 1.04 : 1)
const setting = { ruler, demo: false, brand: { url: 'data:,', name: '无限战纪 1.7.0' } }
const read = (text: string, file = 'simulation.txt') => ({ file, ...parseLog(text, file) })

type Text = Extract<Mark, { kind: 'text' }>
const texts = (p: Picture) => p.marks.filter((m): m is Text => m.kind === 'text')
const lines = (p: Picture) => texts(p).map((m) => m.text)
const edges = ({ x, w, align }: Text) => {
  const left = align === 'right' ? x - w : align === 'center' ? x - w / 2 : x
  return [left, left + w]
}
/** Every text lies inside the margins, and no two of them cover each other. */
function verifyRoom(p: Picture, view: string) {
  assert.equal(p.width, wide)
  const list = texts(p)
  for (const m of list) {
    const [from, to] = edges(m)
    assert.ok(from >= margin - 0.5 && to <= wide - margin + 0.5, view + ': ' + m.text)
    assert.ok(m.y > margin && m.y < p.height - 20, view + ': ' + m.text)
  }
  for (const [i, a] of list.entries())
    for (const b of list.slice(i + 1)) {
      if (Math.abs(a.y - b.y) >= (a.font.size + b.font.size) * 0.45) continue
      const [[a0, a1], [b0, b1]] = [edges(a), edges(b)]
      assert.ok(a1 <= b0 + 0.5 || b1 <= a0 + 0.5, view + ': ' + a.text + ' / ' + b.text)
    }
}

test('图片里的文字：放不下时按词换行，标点不在行首，最后一行用省略号', () => {
  const sheet = new Sheet(ruler)
  const font = { size: 20 }
  assert.deepEqual(sheet.wrap('希尔维斯翠丝与风暴怨灵', font, 130), ['希尔维斯翠丝', '与风暴怨灵'])
  assert.deepEqual(sheet.wrap('治疗提前抬血，不要贪', font, 120), ['治疗提前抬', '血，不要贪'])
  assert.deepEqual(sheet.wrap("The Restoration of Ala'ro", font, 150), ['The Restoration', "of Ala'ro"])
  assert.deepEqual(sheet.wrap('Sylvestris and Stormwraith', font, 100, 2), ['Sylvestris', 'and Stor…'])
  assert.equal(sheet.cut('短', font, 100), '短')
  // Digits of a figure all take the same room, so that 1 and 8 stand under each other.
  const narrow: Ruler = (text, size) => [...text].reduce((w, c) => w + size * (c === '1' ? 0.4 : 0.6), 0)
  const figures = new Sheet(narrow)
  assert.equal(figures.measure('111', { size: 20, figures: true }), figures.measure('888', { size: 20 }))
})

test('今日总结的图：每个首领一行，打断和驱散按整场合计，三种语言都放得下，没有成员的名字', () => {
  const book = read(summitLog())
  const [night] = nights([book]).map(nightReport)
  assert.equal(night.zones[0].bosses.length, 13)
  for (const locale of locales) {
    const p = nightPicture(night, locale, setting)
    verifyRoom(p, locale)
    const all = lines(p)
    assert.doesNotMatch(all.join('\n'), /队员|测试|Player|隊員/)
    if (locale === 'en') assert.doesNotMatch(all.join('\n').replace(setting.brand.name, ''), /[㐀-鿿]/)
    // No name of a boss is cut.
    assert.ok(!all.some((text) => text.includes('…')), locale)
    // A result has a shape and a word, not only a colour.
    assert.equal(p.marks.filter((m) => m.kind === 'glyph' && m.name === 'check').length, 12)
    assert.equal(p.marks.filter((m) => m.kind === 'glyph' && m.name === 'cross').length, 1)
  }
  const p = nightPicture(night, 'zh-CN', setting)
  const row = (name: string) => {
    const { y } = texts(p).find((m) => m.text === name)!
    return texts(p).filter((m) => m.y === y).map((m) => m.text)
  }
  assert.deepEqual(row('首领'), ['首领', '结果', '开怪', '最低', '用时', '阵亡', '打断', '驱散'])
  assert.deepEqual(row('班达拉尔，巅峰守卫'), ['班达拉尔，巅峰守卫', '击杀', '1', '—', '05:00', '1', '1', '21'])
  assert.deepEqual(row('老暮暗潜伏者'), ['老暮暗潜伏者', '击杀', '2', '40.0%', '10:00', '9', '4', '44'])
  assert.deepEqual(row('荒野之王'), ['荒野之王', '未击杀', '14', '20.5%', '1:10:00', '112', '182', '462'])
  // Written on the day only. A time of day would lead back to the raid.
  assert.equal(lines(p)[0], '1 月 10 日 周六')
  assert.ok(!lines(p).some((text) => /\d:\d\d–/.test(text)))
  assert.equal(p.file, 'ForeverLens-今日总结-2026-01-10')
  assert.equal(lines(p).at(-1), '无限战纪 1.7.0')
})

test('今日总结的图：多个副本各有一张表，演示数据写明演示', () => {
  const [night] = nights([read(nightLog())]).map(nightReport)
  const all = lines(nightPicture(night, 'zh-CN', setting))
  assert.deepEqual(['奥妮克希亚的巢穴', '1 / 1', '深穴', '6 / 9'].map((text) => all.includes(text)), [true, true, true, true])
  assert.ok(!all.includes('演示'))
  assert.ok(lines(nightPicture(night, 'zh-CN', { ...setting, demo: true })).includes('演示'))
  // A dungeon has no list of bosses to compare with, and nobody was interrupted there.
  const [later] = nights([read(laterLog())]).map(nightReport)
  for (const locale of locales) verifyRoom(nightPicture(later, locale, setting), locale)
  assert.ok(lines(nightPicture(later, 'zh-CN', setting)).includes('击杀 1 · 全程 8 分钟'))
  assert.ok(lines(nightPicture(later, 'en', setting)).includes('1 killed · Length 8m'))
})

test('打断和驱散：两份日志里同时记下的一次只算一次', () => {
  const { fights } = read(raidLog(20))
  const counts = (pulls: Fight[]) => {
    const support = supportOf(pulls)
    return pulls.map((f) => [support([f], 'interrupt'), support([f], 'dispel')])
  }
  assert.deepEqual(counts(fights), [[1, 1], [1, 1]])
  const late = (ms: number) => ({
    ...fights[0],
    id: 'other',
    started: new Date(Date.parse(fights[0].started + 'Z') + ms).toISOString().slice(0, -1),
  })
  // The later of the two has nothing of its own, so that the rows still add up to the evening.
  assert.deepEqual(counts([late(150), fights[0]]), [[0, 0], [1, 1]])
  assert.deepEqual(counts([fights[0], late(900)]), [[1, 1], [1, 1]])
  assert.deepEqual(counts([late(100), fights[0], late(150), late(200)]), [[0, 0], [1, 1], [0, 0], [0, 0]])
  const twice = (ms: number) => ({
    ...late(ms),
    events: fights[0].events.flatMap((e) =>
      e.kind === 'interrupt' || e.kind === 'dispel' ? [e, { ...e }] : [e]),
  })
  assert.deepEqual(counts([twice(0), twice(20), twice(30)]), [[2, 2], [0, 0], [0, 0]])
  assert.deepEqual(counts([fights[0], twice(20), twice(30)]), [[1, 1], [1, 1], [0, 0]])
})

const [fallen] = read(fallenLog()).fights
/** In the language of the program, as the dialog asks for it. */
function spoken<T>(locale: Locale, ask: () => T): T {
  preferences(locale, false)
  try {
    return ask()
  } finally {
    preferences('zh-CN', false)
  }
}
const wiped = (f: Fight, { locale = 'zh-CN' as Locale, keep = false, all = [f] } = {}) =>
  spoken(locale, () => wipePicture(f, exportRoster(f, roster(f, false), keep), all, locale, setting, keep))
/** The words of the card at this heading, read downwards, one column after the other. */
const columns = (p: Picture, heading: string) => {
  const list = texts(p)
  // The legend of the chart above can say the same word.
  const { y } = list.filter((m) => m.text === heading).at(-1)!
  const below = list.filter((m) => m.y > y + 20 && m.y < p.height - 50)
  const middle = wide / 2
  const read = (side: Text[]) =>
    side.sort((a, b) => a.y - b.y || edges(a)[0] - edges(b)[0]).map((m) => m.text)
  return [read(below.filter((m) => edges(m)[0] < middle - 10)), read(below.filter((m) => edges(m)[0] >= middle - 10))]
}
const times = (list: string[]) => list.filter((text) => /^\d\d:\d\d$/.test(text))

test('团灭经过的图：四十次阵亡和最长的名字都放得下，不留姓名时一个也不出现', () => {
  const names = fallen.actors.flatMap((a) => (a.kind === 'player' ? a.name.replace('-PvP-CN', '') : []))
  assert.equal(names.length, 40)
  const parts = names.flatMap((name) => name.split('-'))
  for (const locale of locales)
    for (const keep of [false, true]) {
      const p = wiped(fallen, { locale, keep })
      verifyRoom(p, locale + ' ' + keep)
      const all = lines(p)
      const said = [p.title, p.file, ...all].join('\n')
      if (keep) for (const name of names) assert.ok(all.includes(name), locale + ': ' + name)
      else for (const part of parts) assert.ok(!said.includes(part), locale + ': ' + part)
      if (locale === 'en' && !keep) assert.doesNotMatch(said.replace(setting.brand.name, ''), /[㐀-鿿]/)
    }
  // Without names the file says no time either: it would lead back to the raid.
  assert.equal(wiped(fallen).file, 'ForeverLens-团灭经过-希尔维斯翠丝与风暴怨灵-第 1 次')
  assert.equal(wiped(fallen, { keep: true }).file, 'ForeverLens-团灭经过-希尔维斯翠丝与风暴怨灵-第 1 次-20260116-2000')
  assert.ok(!lines(wiped(fallen, { keep: true })).some((text) => /2026|1 月|20:0/.test(text)))
})

test('团灭经过的图：死因和建议与机制复盘同一句，阵亡按先后竖着读，收尾另起一行', () => {
  const r = exportRoster(fallen, roster(fallen, false), false)
  const c = conclusion(fallen, r, false)!
  const all = lines(wiped(fallen))
  assert.deepEqual([c.before, c.count, c.killer!.count, c.killer!.spell], [2, 7, 3, '箭雨'])
  for (const text of ['此前 2 人阵亡 · 最早 00:40', '01:40–01:44', '7 人阵亡', '3 人死于', '箭雨', '37.5%', '最低血量'])
    assert.ok(all.includes(text), text)
  assert.ok(all.join('').includes(c.advice!), c.advice)
  assert.ok(all.includes('海加尔峰 · 40 人 · 第 1 次 · 用时 02:42'))

  const [left, right] = columns(wiped(fallen), '阵亡')
  const order = r.deaths.map((e) => e.t)
  const seconds = (text: string) => +text.slice(0, 2) * 60 + +text.slice(3)
  assert.deepEqual([...times(left), ...times(right)].map(seconds), order.map((t) => Math.floor(t + 0.0005)))
  // Half of the forty lay dead with the twentieth.
  assert.equal([...left, ...right].filter((text) => text === '收尾阶段').length, 1)
  assert.equal(right[0], '收尾阶段')
  assert.equal(times(left).length, 20)

  // The attempt has the number it has everywhere else.
  const evening = parseLog(nightLog(), 'evening.txt').fights
  const last = evening.filter((f) => f.encounter === 3490).at(-1)!
  assert.ok(lines(wiped(last, { all: evening })).includes('深穴 · 10 人 · 第 14 次 · 用时 06:29'))
})

test('团灭经过的图：没有集中减员、没有生命数据、自愿牺牲时各写各的', () => {
  const [lone] = read(loneLog()).fights
  const deaths = lone.events.filter((e) => e.kind === 'death')
  const only = { ...lone, id: 'only', events: lone.events.filter((e) => e.kind !== 'death' || e === deaths[0]) }
  const p = wiped(only)
  verifyRoom(p, 'only')
  assert.ok(lines(p).includes('1 人阵亡') && lines(p).includes('死于') && !lines(p).includes('集中减员'))
  assert.ok(p.marks.some((m) => m.kind === 'box' && m.fill?.includes('--gold')))
  assert.deepEqual(times(columns(p, '阵亡').flat()), ['00:22'])

  const blind = { ...lone, id: 'blind', actors: lone.actors.map((a) => ({ ...a, samples: [] })) }
  const q = wiped(blind)
  verifyRoom(q, 'blind')
  assert.ok(lines(q).includes('阵亡时间') && !lines(q).includes('首领血量') && !lines(q).includes('最低血量'))

  // A paladin who gave his life stands in the course with his label and is no cause.
  const { dst, t } = deaths[0]
  const spell = { spell: '神圣干涉', spellId: 19752 }
  const given = {
    ...lone,
    id: 'given',
    events: lone.events.map((e) => (e.kind === 'damage' && e.dst === dst && t - e.t < 1 ? { ...e, src: dst, ...spell } : e)),
  }
  const words = lines(wiped(given))
  assert.ok(words.includes('主动牺牲') && !words.some((text) => text.startsWith('此前')))
  // Nobody died: the picture still holds the boss and how far it got.
  const none = { ...lone, id: 'none', events: lone.events.filter((e) => e.kind !== 'death') }
  verifyRoom(wiped(none), 'none')
})

const [stand] = read(lastStandLog()).fights
const died = (f: Fight, { locale = 'zh-CN' as Locale, keep = false, nth = 0 } = {}) =>
  spoken(locale, () => {
    const r = exportRoster(f, roster(f, false), keep)
    return deathPicture(f, r, r.deaths.at(nth)!, [f], locale, setting, keep)
  })
/** The lines of text from this one downwards, each from left to right. */
const linesFrom = (p: Picture, heading: string) => {
  const { y } = texts(p).find((m) => m.text === heading)!
  const rows = new Map<number, Text[]>()
  for (const m of texts(p).filter((m) => m.y >= y && m.y < p.height - 50)) {
    // A small text beside a large one stands one unit lower.
    const key = Math.round(m.y / 4)
    const near = [key, key - 1, key + 1].find((k) => rows.has(k)) ?? key
    rows.set(near, [...(rows.get(near) ?? []), m])
  }
  return [...rows.values()].map((row) => row.sort((a, b) => edges(a)[0] - edges(b)[0]).map((m) => m.text).join(' '))
}

test('一次阵亡的图：每次受伤一行，其间的治疗并成一行，生命值是这一行之后的', () => {
  const p = died(stand)
  const mark = (time: string, amount: number, left: number) => `−${time} 秒 渡鸦印记 索尼娅·暗影之谷 −${amount} ${left}%`
  assert.deepEqual(linesFrom(p, '时间'), [
    '时间 技能 来源 变化 生命值',
    '此前还有 4 条',
    mark('7.5', 100, 63),
    mark('7.0', 100, 60),
    mark('6.5', 100, 58),
    mark('6.0', 100, 55),
    '−5.8 秒 特效治疗石 队员 06 +500 68%',
    mark('5.5', 100, 65),
    // Not the 78 % after the first of the three heals.
    mark('5.0', 100, 63),
    '−4.1 秒 期间治疗 ×3 2 人 +1,300 95%',
    mark('4.0', 150, 91),
    mark('3.5', 150, 88),
    mark('3.0', 150, 84),
    mark('2.5', 150, 80),
    mark('2.0', 150, 76),
    mark('1.5', 150, 73),
    '−0.9 秒 圣光闪现 队员 03 +200 78%',
    '0.0 秒 暗影打击 索尼娅·暗影之谷 −3,100 0%',
  ])
  assert.deepEqual(linesFrom(p, '最近 10 秒的血量')[0], '最近 10 秒的血量 承伤 5,500 有效治疗 2,000 吸收 600')
  // What a shield took stands behind the hit, also when nothing came through.
  const quick = { ...stand, id: 'quick', events: stand.events.filter((e) => e.t < 51.2 || e.t > 58) }
  assert.deepEqual(linesFrom(died(quick), '时间').slice(1, 3), [
    '−9.6 秒 真言术：盾 队员 05 吸收 100 0 88%',
    '−9.0 秒 近战攻击 索尼娅·暗影之谷 吸收 500 −700 70%',
  ])
})

test('一次阵亡的图：最后一击、建议和自救与页面上同一句，三种语言都不出现名字', () => {
  const all = lines(died(stand))
  for (const text of ['队员 06', '01:00', '索尼娅·暗影之谷 · 深穴 · 第 1 次', '最后一击', '−3,100', '索尼娅·暗影之谷 · 过杀 900 · 受击前生命 78%'])
    assert.ok(all.includes(text), text)
  const r = roster(stand, false)
  const issue = reviewFight(stand, r).issues.find((i) => i.kind === 'death' && i.event === r.deaths[0])!
  assert.ok(adviceText(issue, stand, false) && all.join('').includes(adviceText(issue, stand, false)!))
  assert.deepEqual(linesFrom(died(stand), '前 10 秒用过').slice(0, 3), [
    '前 10 秒用过 特效治疗石 5.8 秒前 树皮术 7.8 秒前',
    '身上还有 树皮术 剩 7.2 秒',
    '本场用过 树皮术 2 次 特效治疗石 1 次',
  ])
  for (const f of [stand, fallen])
    for (const locale of locales)
      for (const keep of [false, true]) {
        const p = died(f, { locale, keep, nth: -1 })
        verifyRoom(p, locale + ' ' + keep)
        const said = [p.title, p.file, ...lines(p)].join('\n')
        assert.equal(/测试甲|霜语者|暮光传人|Wilhelmina|Moonwhispers/.test(said), keep, locale)
        if (locale === 'en' && !keep && f === stand) assert.doesNotMatch(said.replace(setting.brand.name, ''), /[㐀-鿿]/)
      }
  assert.equal(died(stand).file, 'ForeverLens-阵亡详情-索尼娅·暗影之谷-第 1 次-队员 06')
  assert.ok(!lines(died(stand, { keep: true })).some((text) => /2026|1 月|20:0/.test(text)))
})

test('一次阵亡的图：没有最后一击、没有生命数据、自愿牺牲和小怪战斗时各写各的', () => {
  const [{ dst }] = stand.events.filter((e) => e.kind === 'death')
  const draw = (id: string, more: Partial<Fight>) => {
    const p = died({ ...stand, id, ...more })
    verifyRoom(p, id)
    return p
  }
  const without = (id: string, more: Partial<Fight>) => lines(draw(id, more))
  const silent = without('silent', { events: stand.events.filter((e) => e.kind === 'death' || e.dst !== dst) })
  assert.ok(silent.includes('没有记录到最后一击') && silent.includes('本时段没有记录到伤害事件。'))
  const blind = without('blind', { actors: stand.actors.map((a) => ({ ...a, samples: [] })) })
  assert.deepEqual(blind.filter((text) => /%$|的血量$/.test(text)), ['0%'])
  // The boss did not do it, so there is nothing to advise and nothing in red.
  const spell = { spell: '神圣干涉', spellId: 19752, src: dst, extra: '即死', amount: undefined, excess: undefined }
  const last = stand.events.filter((e) => e.kind === 'damage' && e.dst === dst).at(-1)
  const gave = draw('given', { events: stand.events.map((e) => (e === last ? { ...e, ...spell } : e)) })
  const given = lines(gave)
  assert.ok(given.includes('主动牺牲') && !given.includes('最后一击') && !given.some((text) => text.includes('过杀')))
  assert.ok(!gave.marks.some((m) => m.kind === 'box' && m.fill?.includes('--red')))
  // Pulls of trash have no number.
  assert.ok(without('trash', { result: 'pack', encounter: 0, name: '模拟小怪' }).includes('模拟小怪 · 深穴'))
})
