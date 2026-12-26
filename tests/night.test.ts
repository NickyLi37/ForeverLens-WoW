import { test } from 'node:test'
import assert from 'node:assert/strict'
import { abilityName } from '../src/abilityNames.ts'
import type { Locale } from '../src/locale.ts'
import type { Actor, Fight } from '../src/model.ts'
import { apportion, duration, killStats, nightReport, nights, nightText, resetKey, type Night } from '../src/night.ts'
import { parseLog } from '../src/parser.ts'
import { laterLog, nightLog, raidLog } from './fixture.ts'

const read = (text: string, file = 'simulation.txt') => ({ file, ...parseLog(text, file) })
const [wipe, kill] = read(raidLog(20)).fights
const evening = read(nightLog(), 'evening.txt')
const [long, short] = nights([evening]).map(nightReport)
const [later] = nights([read(laterLog())]).map(nightReport)
const evenings = (...fights: Fight[]) => nights([{ file: wipe.file, fights }])

const shift = (f: Fight, ms: number) =>
  new Date(Date.parse(f.started + 'Z') + ms).toISOString().slice(0, -1)
const pull = (started: string, seconds = 60, more: Partial<Fight> = {}): Fight => ({
  ...wipe,
  id: [started, more.encounter, more.result].join('|'),
  started: '2026-01-' + started,
  duration: seconds,
  ...more,
})
const trash = (started: string, seconds: number) => pull(started, seconds, { result: 'pack' })
const dates = (...fights: Fight[]) => evenings(...fights).map((night) => night.date)

test('间隔超过四小时才算另一晚，跨过午夜仍是同一晚，六点前开始的算前一天', () => {
  const [night, ...others] = evenings(kill, wipe)
  assert.equal(others.length, 0)
  assert.equal(night.date, '2026-01-01')
  assert.deepEqual(night.pulls, [wipe, kill])

  // The first pull ends at 19:10.
  const first = pull('07T19:00:00.000', 600)
  assert.deepEqual(dates(first, pull('07T23:10:00.000')), ['2026-01-07'])
  assert.deepEqual(dates(first, pull('07T23:10:00.001')), ['2026-01-07', '2026-01-07'])
  assert.deepEqual(dates(first, trash('07T22:00:00.000', 90), pull('08T02:01:30.000')), ['2026-01-07'])

  assert.deepEqual(dates(pull('08T05:59:59.999')), ['2026-01-07'])
  assert.deepEqual(dates(pull('08T06:00:00.000')), ['2026-01-08'])
  assert.deepEqual(dates(pull('01T00:30:00.000')), ['2025-12-31'])
})

test('最近的一晚排在最前，没有开过首领的不算一晚', () => {
  assert.deepEqual([long.date, short.date], ['2026-01-07', '2026-01-05'])
  assert.deepEqual([long.pulls.length, short.pulls.length], [27, 2])
  assert.deepEqual(nights([]), [])
  assert.deepEqual(evenings(trash('07T19:00:00.000', 90)), [])
})

test('两份日志都录到的开怪只算一次，时钟差多少都一样，同时开打的另一个团不合并', () => {
  const copy = read(nightLog(), 'copy.txt')
  const [twice] = nights([copy, evening]).map(nightReport)
  assert.equal(twice.pulls.length, 27)
  for (const key of ['zones', 'parts', 'minutes', 'deaths', 'causes'] as const)
    assert.deepEqual(
      JSON.stringify(twice[key]).replaceAll('copy.txt', 'evening.txt'),
      JSON.stringify(long[key]),
      key,
    )
  // The other clock is 47 seconds ahead or an hour behind.
  for (const ms of [47000, -3600000]) {
    const fights = copy.fights.map((f) => ({ ...f, started: shift(f, ms) }))
    const [night, ...others] = nights([evening, { ...copy, fights }]).map(nightReport)
    assert.equal(others.length, 1)
    assert.deepEqual([night.pulls, night.trash], [long.pulls, long.trash])
  }

  const actors = wipe.actors.map((a) => ({ ...a, id: a.id + '0' }))
  const strangers = { ...wipe, file: 'other.txt', id: 'other', started: shift(wipe, 400), actors }
  const [both] = nights([
    { file: wipe.file, fights: [wipe] },
    { file: 'other.txt', fights: [strangers] },
  ])
  assert.deepEqual(both.pulls, [wipe, strangers])
})

test('两人接力录的日志时钟不同时，仍合成完整的一晚，不多出没有记录的时间', () => {
  // Without one of the pulls a break lasts longer than five minutes. Only the logs tell that
  // nothing is missing there.
  const fights = long.pulls.filter((_, i) => i !== 20)
  const last = fights.at(-1)!
  const middle = fights.findIndex((f) => f.encounter === 3487 && f.result === 'kill')
  const until = (f: Fight) => shift(f, f.duration * 1000)
  const log = (file: string, list: Fight[], from: string, to: string) => ({
    file,
    fights: list.map((f) => ({ ...f, file, id: file + f.id })),
    recordings: [{ from, to }],
  })
  const whole = log('evening.txt', fights, fights[0].started, until(last))
  // Both saw the kill in the middle. The second clock is an hour behind.
  const first = log('first.txt', fights.slice(0, middle + 1), fights[0].started, until(fights[middle]))
  const late = (f: Fight) => ({ ...f, started: shift(f, -3600000) })
  const second = log(
    'second.txt',
    fights.slice(middle).map(late),
    late(fights[middle]).started,
    until(late(last)),
  )
  const [expected] = nights([whole]).map(nightReport)
  const [night, ...others] = nights([first, second]).map(nightReport)
  assert.equal(others.length, 0)
  assert.deepEqual(
    night.pulls.map((f) => f.started),
    expected.pulls.map((f) => f.started),
  )
  assert.deepEqual([night.from, night.to, night.unlogged], [expected.from, expected.to, []])
  assert.deepEqual(night.parts, expected.parts)
})

test('副本和首领按到过的顺序排列，图鉴里没有的首领保留原名，不计入首领总数', () => {
  assert.deepEqual(
    long.zones.map((z) => [z.zone, z.wins, z.total, z.bosses.length]),
    [
      ['奥妮克希亚的巢穴', 1, 1, 1],
      ['深穴', 6, 9, 7],
    ],
  )
  assert.deepEqual([long.wins, long.total], [7, 10])
  assert.deepEqual(
    long.zones[1].bosses.map((b) => [b.boss?.encounter, b.state, b.pulls.length, b.seconds]),
    [
      [3491, 'kill', 1, 172],
      [3483, 'kill', 2, 324],
      [3484, 'kill', 3, 623],
      [3485, 'kill', 2, 433],
      [3486, 'kill', 1, 233],
      [3487, 'kill', 3, 577],
      [3490, 'wipe', 14, 3611],
    ],
  )
  const [, , amethrax] = long.zones[1].bosses
  assert.deepEqual([amethrax.kills, amethrax.since, amethrax.best], [[3], [], undefined])

  const unknown = pull('07T19:30:00.000', 60, { mapId: 3052, name: ' 模拟首领 ' })
  const known = pull('07T19:20:00.000', 60, { encounter: 3491, mapId: 3052, result: 'kill' })
  const report = nightReport(evenings(known, unknown)[0])
  assert.deepEqual([report.wins, report.total], [1, 9])
  assert.deepEqual(report.zones[0].bosses.map((b) => b.boss?.name), ['寒嚎', undefined])
  assert.match(nightText(report, 'zh-CN'), /\n未击杀：模拟首领（1 次，最低 14\.6%）\n/)
  assert.match(nightText(report, 'en'), /\nNot killed: 模拟首领 \(1 pull, lowest 14\.6%\)\n/)
})

test('只有团本写首领总数，五人本只写击杀数，两种都有时不写合计', () => {
  assert.deepEqual(
    later.zones.map((z) => [z.zone, z.wins, z.total]),
    [
      ['诺莫瑞根', 1, undefined],
      ['挖掘场：湿地', 1, undefined],
      ['深穴', 1, 9],
    ],
  )
  assert.deepEqual([later.wins, later.total], [3, undefined])
  const head = (locale: Locale) => nightText(later, locale).split('\n')[0]
  assert.equal(head('zh-CN'), '1 月 9 日 周五 · 诺莫瑞根 击杀 1 · 挖掘场：湿地 击杀 1 · 深穴 1/9')
  assert.equal(head('zh-TW'), '1 月 9 日 週五 · 諾姆瑞根 擊殺 1 · 挖掘場：濕地 擊殺 1 · 地深獸穴 1/9')
  assert.equal(
    head('en'),
    'Fri, Jan 9 · Gnomeregan 1 killed · Excavation Site: Wetlands 1 killed · The Barrow Deeps 1/9',
  )
})

test('没击杀的场次写还剩多少，和场次选单一致，没有高级日志时为未知', () => {
  const lows = (at: number) =>
    long.zones[1].bosses[at].pulls.map((p) => p.reach && Math.round(p.reach.rest * 1000) / 10)
  assert.deepEqual(lows(2), [44, 12, undefined])
  // Both bosses share one health bar.
  assert.deepEqual(lows(3), [30, undefined])
  assert.deepEqual(lows(6), [92, 71, 74, 55, 58, 41, 37, 44, 29, 31, 18, 22, 9.6, 3.2])
  assert.equal(long.zones[1].bosses[3].best, undefined)
  assert.equal(long.zones[1].bosses[6].best, long.zones[1].bosses[6].pulls[13])

  const plain = nightReport(nights([read(raidLog(20, false))])[0])
  const [row] = plain.zones[0].bosses
  assert.deepEqual(row.pulls.map((p) => p.reach), [undefined, undefined])
  assert.deepEqual([row.best, row.state], [undefined, 'kill'])
  assert.doesNotMatch(nightText(plain, 'zh-CN'), /最低/)

  // The second boss of an encounter is missing from the shorter log of an early wipe.
  const both = long.zones[1].bosses[3].pulls.map((p) => p.fight)
  const alone = { ...both[0], actors: both[0].actors.filter((a) => !a.id.includes('-259906-')) }
  const [mixed] = nightReport(evenings(alone, both[1])[0]).zones[0].bosses
  assert.deepEqual(mixed.pulls.map((p) => p.reach?.rest.toFixed(2)), ['0.30', undefined])
})

test('加拉里斯倒过以后写卡斯里斯的血量，多个首领写还剩几个，不写倒下那位的 0%', () => {
  const boss = wipe.actors.find((a) => a.kind === 'boss')!
  const swing = wipe.events.find((e) => e.damage)!
  // Each unit with its number, its name and its health in percent, second by second.
  const attempt = (minute: number, encounter: number, ...units: [number, string, ...number[]][]) => {
    const foes = units.map(([npc, name, ...health]): Actor => ({
      ...boss,
      id: `Creature-0-9000-2981-10001-${npc}-00000000AA`,
      name,
      kind: npc === 254472 ? 'enemy' : 'boss',
      samples: health.map((v, t) => ({ t, hp: v * 10, max: 1000, x: 0, y: 0, facing: 0 })),
    }))
    return pull(`07T20:${minute}:00.000`, 60, {
      encounter,
      mapId: 2981,
      name: encounter === 3345 ? '深渊者加拉里斯' : '迷时军团',
      actors: [...wipe.actors.filter((a) => a.kind === 'player'), ...foes],
      events: foes.map((a) => ({ ...swing, dst: a.id })),
    })
  }
  const night = nightReport(
    evenings(
      attempt(10, 3345, [250075, '加拉里斯', 100, 31]),
      attempt(15, 3345, [250075, '加拉里斯', 100, 0, 90], [254472, '卡斯里斯', 100, 70]),
      attempt(20, 3345, [250075, '加拉里斯', 100, 0, 60], [254472, '卡斯里斯', 100, 42]),
      attempt(25, 3345, [250075, '加拉里斯', 100, 0, 95], [254472, '卡斯里斯', 100, 88]),
      attempt(30, 3339, [250080, '甲', 100, 60], [250081, '乙', 100, 50], [261790, '丙', 100, 90]),
      attempt(35, 3339, [250080, '甲', 100, 0], [250081, '乙', 100, 0], [261790, '丙', 100, 18]),
    )[0],
  )
  const [gharalis, legion] = night.zones[0].bosses
  assert.deepEqual([gharalis.best, legion.best], [gharalis.pulls[2], legion.pulls[1]])
  assert.match(
    nightText(night, 'zh-CN'),
    /\n未击杀：深渊者加拉里斯（4 次，卡斯里斯 42\.0%）、迷时军团（2 次，剩 1\/3）$/,
  )
  assert.match(nightText(night, 'en'), /; [^;]+ \(2 pulls, 1\/3 left\)$/)

  // They come one after the other. An evening that only met the first counts all of them, too.
  const one = { ...attempt(30, 3339, [250080, '甲', 100, 35]), started: '2026-01-05T20:00:00.000' }
  const all = attempt(35, 3339, [250080, '甲', 100, 0], [250081, '乙', 100, 50], [261790, '丙', 100, 90])
  assert.match(
    nightText(nightReport(evenings(one, all)[1]), 'zh-CN'),
    /\n未击杀：迷时军团（1 次，剩 3\/3）$/,
  )
})

test('时间分为首领战、小怪和脱战，重叠的记录不重复计算', () => {
  // One trash pack before each of the eight bosses, 60 seconds before Onyxia and 150 elsewhere.
  const boss = 204 + 172 + 324 + 623 + 433 + 233 + 577 + 3611
  assert.equal(long.pulls.reduce((sum, f) => sum + f.duration, 0), boss)
  assert.equal(long.trash.reduce((sum, f) => sum + f.duration, 0), 60 + 7 * 150)
  const whole = (long.to - long.from) / 1000
  assert.ok(Math.abs(long.minutes - whole / 60) < 1)
  assert.deepEqual(
    long.parts.map((p) => [p.key, p.percent]),
    [
      ['boss', 55],
      ['trash', 10],
      ['rest', 35],
      ['missing', 0],
    ],
  )
  assert.ok(Math.abs(long.parts[0].percent - (100 * boss) / whole) < 1)
  assert.equal(long.parts.reduce((sum, p) => sum + p.minutes, 0), long.minutes)

  // Sixty minutes: a pull of 24, trash that another log saw during and after it, then a break.
  const [night] = evenings(
    pull('07T19:00:00.000', 1440),
    trash('07T19:12:00.000', 1080),
    trash('07T19:15:00.000', 900),
    pull('07T19:59:00.000', 60),
  )
  assert.deepEqual(nightReport(night).parts, [
    { key: 'boss', percent: 42, minutes: 25 },
    { key: 'trash', percent: 10, minutes: 6 },
    { key: 'rest', percent: 48, minutes: 29 },
    { key: 'missing', percent: 0, minutes: 0 },
  ])
})

test('没有任何日志覆盖的时间算无记录，不算脱战，和日志分成几份无关', () => {
  const stretch = (from: string, to: string) => ({ from: '2026-01-07T' + from, to: '2026-01-07T' + to })
  const first = [pull('07T20:00:00.000', 180), pull('07T20:20:00.000', 180)]
  const last = [pull('07T22:31:00.000', 180, { result: 'kill' })]
  const recordings = [
    stretch('19:58:00.000', '20:23:00.000'),
    stretch('22:30:00.000', '22:40:00.000'),
  ]
  const file = wipe.file
  const files = [
    { file, fights: first, recordings: [recordings[0]] },
    { file, fights: last, recordings: [recordings[1]] },
  ]
  const report = nightReport(nights(files)[0])
  assert.deepEqual(report.unlogged, [
    { from: Date.UTC(2026, 0, 7, 20, 23), to: Date.UTC(2026, 0, 7, 22, 30) },
  ])
  assert.deepEqual(report.parts, [
    { key: 'boss', percent: 6, minutes: 9 },
    { key: 'trash', percent: 0, minutes: 0 },
    { key: 'rest', percent: 12, minutes: 18 },
    { key: 'missing', percent: 82, minutes: 127 },
  ])
  assert.match(nightText(report, 'zh-CN'), /（首领战 6%，脱战 12%，无记录 82%）/)
  assert.match(nightText(report, 'en'), /\(boss fights 6%, out of combat 12%, not logged 82%\)/)

  const fights = [...first, ...last]
  const [together] = nights([{ file, fights, recordings }])
  assert.deepEqual(together.unlogged, report.unlogged)
  assert.deepEqual(later.unlogged, [
    { from: Date.UTC(2026, 0, 9, 20, 18), to: Date.UTC(2026, 0, 9, 21, 20) },
  ])
  assert.equal(later.parts[3].minutes, 62)
  assert.equal(later.parts.reduce((sum, p) => sum + p.minutes, 0), later.minutes)
  // Reports from version 1.0 know the break but not when the log began and ended.
  const gaps = [{ ...stretch('20:23:00.000', '22:30:00.000'), mapId: 3052 }]
  assert.deepEqual(nights([{ file, fights, gaps }])[0].unlogged, report.unlogged)
  assert.deepEqual(nights([{ file, fights }])[0].unlogged, [])

  // Another player went on logging for a while.
  const other = {
    file,
    fights: [trash('07T20:40:00.000', 60)],
    recordings: [stretch('20:10:00.000', '22:10:00.000')],
  }
  assert.deepEqual(nights([...files, other])[0].unlogged, [
    { from: Date.UTC(2026, 0, 7, 22, 10), to: Date.UTC(2026, 0, 7, 22, 30) },
  ])
  // Up to five minutes can be a restart of the game and stay out of combat.
  other.recordings[0].to = '2026-01-07T22:25:00.001'
  const brief = nightReport(nights([...files, other])[0])
  assert.deepEqual([brief.unlogged, brief.parts[3].percent], [[], 0])
})

test('分摊后的整数合计不变', () => {
  assert.deepEqual(apportion([1, 1, 1], 100), [34, 33, 33])
  assert.deepEqual(apportion([0, 0, 0], 100), [0, 0, 0])
  assert.deepEqual(apportion([5, 0, 0], 100), [100, 0, 0])
  for (let i = 1; i < 400; i++) {
    const parts = [i * 7.3, (i * i) % 89, 1000 / i]
    assert.equal(apportion(parts, 100).reduce((a, b) => a + b), 100)
  }
})

test('死因按最后一击计算已确认的阵亡，同名技能合并，只列前五', () => {
  assert.equal(long.deaths, 161)
  assert.deepEqual(
    long.causes.map((c) => [c.spell, c.count]),
    [
      ['暗影之池', 56],
      ['暗影打击', 28],
      ['渡鸦印记', 28],
      ['狂暴巨浪', 16],
      ['紫水晶爆发', 16],
    ],
  )

  // A feigned death carries a 1 in the last field. The other one has no hit to go with it.
  const text = raidLog(20)
  const lines = text.split('\r\n')
  const died = lines.findIndex((line) => line.includes('UNIT_DIED'))
  const feigned = lines[died].replace(/00000020/, '00000003').replace(/0$/, '1')
  const silent = lines[died].replace(/00000020/, '00000004')
  assert.notEqual(feigned, lines[died])
  lines.splice(died, 0, feigned, silent)
  const report = nightReport(nights([read(lines.join('\r\n'))])[0])
  assert.equal(report.deaths, 3)
  assert.deepEqual(report.causes, [{ spell: '裂地', spellId: 90004, count: 2 }])
})

test('多次击杀都写出来，击杀后又开的写次数和其中的最低血量', () => {
  const [boss] = later.zones[2].bosses
  assert.deepEqual([boss.state, boss.kills, boss.since], ['kill', [2], boss.pulls.slice(2)])
  assert.equal(boss.best, boss.pulls[3])
  const line = (night: Night, locale: Locale) => nightText(night, locale).split('\n')[3]
  assert.match(line(later, 'zh-CN'), /、阿梅斯拉克斯（第 2 次，之后又开 2 次，最低 5\.0%）$/)
  assert.match(line(later, 'en'), /; Amethrax \(pull 2, then 2 more, lowest 5\.0%\)$/)

  // Raids of a second and a third group, or a dungeon again and again.
  const row = (results: string) => {
    const fights = [...results].map((result, i) =>
      pull(`07T2${i}:00:00.000`, 60, { result: result === 'k' ? 'kill' : 'wipe' }),
    )
    const night = nightReport(nights([{ file: wipe.file, fights, recordings: [] }])[0])
    return [line(night, 'zh-CN'), line(night, 'en')].map((s) => s.replace(/，?(, )?(最低|lowest) [\d.]+%/, ''))
  }
  assert.deepEqual(row('k'), ['击杀：模拟首领', 'Killed: 模拟首领'])
  assert.deepEqual(row('kkk'), ['击杀：模拟首领（3 次）', 'Killed: 模拟首领 (3 times)'])
  assert.deepEqual(row('wkk'), ['击杀：模拟首领（第 2、3 次）', 'Killed: 模拟首领 (pulls 2 and 3)'])
  assert.deepEqual(row('kww'), ['击杀：模拟首领（之后又开 2 次）', 'Killed: 模拟首领 (then 2 more)'])
  assert.deepEqual(row('kwkw'), [
    '击杀：模拟首领（第 1、3 次，之后又开 1 次）',
    'Killed: 模拟首领 (pulls 1 and 3, then 1 more)',
  ])
})

test('客户端用英文记录的坠落等环境伤害按语言显示', () => {
  const words = ['Falling', 'Drowning', 'Fatigue', 'Fire', 'Lava', 'Slime']
  const named = (locale: Locale) => words.map((word) => abilityName(word, undefined, locale)).join()
  assert.equal(named('zh-CN'), '坠落,溺水,疲劳,火焰,熔岩,软泥')
  assert.equal(named('zh-TW'), '墜落,溺水,疲勞,火焰,熔岩,軟泥')
  assert.equal(named('en'), words.join())
  const last = (locale: Locale) => nightText(later, locale).split('\n').at(-1)
  assert.equal(last('zh-CN'), '死因：紫水晶爆发 19、坠落 6')
  assert.equal(last('zh-TW'), '死因：紫晶爆發 19、墜落 6')
  assert.equal(last('en'), 'Causes of death: Amethyst Expulsion 19, Falling 6')
})

test('文字版只有几行，三种语言都不出现队员姓名', () => {
  assert.equal(
    nightText(short, 'zh-CN'),
    [
      '1 月 5 日 周一 · 奥妮克希亚的巢穴 1/1',
      '开怪 2 次，9 分钟（首领战 60%，脱战 40%）',
      '击杀场次 1 场 · 伤害 20,400（首领本体 20,400）· 有效治疗 0 · 消耗品 0 次',
      '击杀：奥妮克希亚（第 2 次）',
      '死因：火球术 8',
    ].join('\n'),
  )
  assert.equal(
    nightText(short, 'en'),
    [
      "Mon, Jan 5 · Onyxia's Lair 1/1",
      '2 pulls, 9m (boss fights 60%, out of combat 40%)',
      'Kill totals (1) · Damage 20,400 (bosses 20,400) · Effective healing 0 · Consumables 0',
      'Killed: Onyxia (pull 2)',
      'Causes of death: Fireball 8',
    ].join('\n'),
  )
  assert.match(nightText(long, 'zh-CN'), /\n未击杀：索尼娅·暗影之谷（14 次，最低 3\.2%）\n/)
  const tw = nightText(long, 'zh-TW')
  assert.match(tw, /^1 月 7 日 週三 · 奧妮克希亞的巢穴 1\/1 · 地深獸穴 6\/9\n開怪 27 次/)
  assert.match(tw, /\n未擊殺：宋雅‧暗聖（14 次，最低 3\.2%）\n死因：暗影之池 56、/)
  assert.doesNotMatch(nightText(long, 'en'), /[㐀-鿿]/)

  const names = evening.fights.flatMap((f) => f.actors).filter((a) => a.kind === 'player')
  assert.equal(new Set(names.map((a) => a.name)).size, 10)
  for (const locale of ['zh-CN', 'zh-TW', 'en'] as const) {
    const text = nightText(long, locale)
    assert.ok(text.split('\n').length <= 7)
    for (const { name } of names)
      for (const part of [name, ...name.split('-')]) assert.ok(!text.includes(part), part)
  }
})

test('全程和页面上的起止时间对得上，时长按小时和分钟写', () => {
  // From 19:00:50 to 19:43:10, then from 19:00:10 to 19:43:50.
  for (const [from, seconds] of [['07T19:00:50.000', 2540], ['07T19:00:10.000', 2620]] as const)
    assert.equal(nightReport(evenings(pull(from, seconds))[0]).minutes, 43)
  assert.deepEqual(
    [0, 1, 60, 192].map((n) => duration(n, false)),
    ['<1 分钟', '1 分钟', '1 小时', '3 小时 12 分钟'],
  )
  assert.deepEqual([0, 60, 192].map((n) => duration(n, true)), ['<1m', '1h', '3h 12m'])
})

test('击杀汇总合并重叠首领战，保留同毫秒的真实连击，归给宠物主人', () => {
  const actor: Actor = { id: 'Player-a', kind: 'player', name: '甲', samples: [],
    prep: [{ spell: 17531, t: -2 }] }
  const actors: Actor[] = [actor, {id: 'boss', kind: 'boss', name: '首领', samples: []}]
  const hit = { kind: 'damage' as const, src: 'pet', dst: 'boss', spell: '攻击', amount: 9, damage: actor.id }
  const heal = { kind: 'heal' as const, src: actor.id, dst: actor.id, spell: '治疗', amount: 15, heal: actor.id }
  const use = { kind: 'cast' as const, src: actor.id, dst: actor.id, spellId: 17531, spell: '恢复法力' }
  const a = pull('01T23:59:58.000', 6, {
    actors, result: 'kill', restores: [{ who: actor.id, spell: 17531, t: 5.03, amount: 1200, waste: 100, power: 0 }],
    events: [
      { ...hit, t: 1, dst: 'add' }, { ...hit, t: 4 }, { ...hit, t: 4 },
      { ...heal, t: 4 }, { ...use, t: 5 }, { ...use, t: 5.5, spellId: 18385 },
      { ...hit, t: 6, loggedAt: 6.01 },
    ],
  })
  const b = pull('02T00:00:01.000', 8, {
    actors, result: 'kill', inferred: true, restores: [],
    events: [{ ...hit, t: 1 }, { ...hit, t: 1 }, { ...heal, t: 1 }, { ...use, t: 2 },
      { ...hit, t: 3.01 }, { ...heal, t: 5 }, { ...hit, t: 10 }],
  })
  const other = (result: Fight['result']) => ({ ...b, result, started: shift(b, 15000) })
  const stats = killStats([other('pack'), other('wipe'), b, other('partial'), a])
  assert.equal(stats.count, 2)
  assert.equal(stats.inferred, 1)
  assert.equal(stats.overlap, true)
  assert.deepEqual(stats.shared, [{ first: a, second: b, damage: 27, boss: 27, heal: 15, uses: 1 }])
  const report = nightReport(evenings(a, b)[0])
  assert.match(nightText(report, 'zh-CN'), /含 1 场推定，重叠事件已去重/)
  assert.match(nightText(report, 'en'), /1 inferred, overlapping events counted once/)
  assert.deepEqual([stats.damage, stats.boss, stats.heal, stats.uses], [36, 27, 30, 1])
  assert.deepEqual([...stats.items], [[17531, 1]])
  assert.equal(stats.members.length, 1)
  const [me] = stats.members
  assert.deepEqual([me.damage, me.boss, me.heal, me.uses, me.fights], [36, 27, 30, 1, 2])
  assert.equal(killStats([other('wipe')]).members.length, 0)
})

test('疑似重置可恢复计入，短击杀、短伤害、即死、死亡和残缺记录保持原样', () => {
  const miss = { t: 0.5, kind: 'miss' as const, src: 'a', dst: 'b', spell: '射击' }
  const brief = pull('07T22:00:00.000', 1.175, { events: [miss, { ...miss, kind: 'cast', spell: '消失' }] })
  const raw = structuredClone(brief.events)
  const others = [
    pull('07T22:00:03.000', 1, { events: [{ ...miss, kind: 'damage', amount: 1 }] }),
    pull('07T22:00:06.000', 1, { events: [{ ...miss, kind: 'death' }] }),
    pull('07T22:00:09.000', 1, { events: [{ ...miss, kind: 'damage', amount: 0, extra: '即死' }] }),
    pull('07T22:00:12.000', 1, { result: 'partial', events: [miss] }),
    pull('07T22:00:15.000', 15, { events: [miss] }),
    pull('07T22:00:35.000', 1, { result: 'kill', events: [miss] }),
  ]
  const marker = { started: shift(brief, 1800), encounter: brief.encounter, name: brief.name, duration: 0.005 }
  const logs = [{ file: brief.file, fights: [brief, ...others], emptyResets: [marker] }]
  const night = nightReport(nights(logs)[0])
  assert.deepEqual(night.pulls, others)
  assert.deepEqual(night.resets, [brief])
  assert.deepEqual(night.emptyResets, [marker])
  assert.match(nightText(night, 'zh-CN'), /有效开怪 6 次（已排除疑似重置 1 次，瞬间重置 1 次）/)
  assert.match(nightText(night, 'en'), /6 pulls \(excluded 1 suspected reset, 1 instant reset\)/)
  const restored = nightReport(nights(logs, new Set([resetKey(brief)]))[0])
  assert.deepEqual(restored.pulls, [brief, ...others])
  assert.match(nightText(restored, 'zh-CN'), /有效开怪 7 次（已排除瞬间重置 1 次）/)
  assert.deepEqual(brief.events, raw)
  const only = nightReport(evenings(brief)[0])
  assert.equal(only.pulls.length, 0)
  assert.equal(only.resets.length, 1)
  assert.equal(only.zones.length, 1)
  assert.match(nightText(only, 'zh-CN'), /有效开怪 0 次/)
})

test('全部场次的复制口径跟随选择，重叠护盾只归给施法者一次', () => {
  const member: Actor = { id: 'p', kind: 'player', name: '甲', samples: [] }
  const pet: Actor = { id: 'pet', kind: 'pet', owner: member.id, name: '宠物', samples: [] }
  const boss: Actor = { id: 'boss', kind: 'boss', name: '首领', samples: [] }
  const shield = { kind: 'absorb' as const, src: pet.id, dst: member.id, amount: 25, spell: '护盾' }
  const first = pull('01T21:00:00.000', 30, {
    actors: [member, pet, boss], result: 'kill', events: [{ ...shield, t: 10 }, { ...shield, t: 12, dst: boss.id }],
  })
  const next = pull('01T21:00:05.000', 40, {
    actors: [member, pet, boss], result: 'wipe', encounter: 999,
    events: [{ ...shield, t: 5 }, { ...shield, t: 35, amount: 11 }],
  })
  const report = nightReport({ ...evenings(first)[0], pulls: [first, next] })
  assert.equal(report.kills.shield, 25)
  assert.equal(report.allPulls.shield, 36)
  assert.equal(report.allPulls.members[0].shield, 36)
  assert.equal(report.allPulls.shared[0].shield, 25)
  assert.match(nightText(report, 'zh-CN', 'all'), /全部首领战 2 场.*有效治疗（含盾） 36/)
  assert.match(nightText(report, 'en', 'all'), /All boss pulls \(2, overlapping events counted once\).*shields 36/)
  assert.match(nightText(report, 'zh-CN', 'kills'), /击杀场次 1 场.*有效治疗（含盾） 25/)
})

test('战前覆盖按可确认的场次计数，延续合剂不代表已经检查食物和药剂', () => {
  const player: Actor = { id: 'Player-1', name: '甲', kind: 'player', samples: [] }
  const withActor = (second: number, extra: Partial<Actor>) =>
    pull('01T20:00:' + second + '.000', 5, {
      actors: [{ ...player, ...extra }], result: 'kill', events: [], restores: [],
    })
  const stats = killStats([
    withActor(10, { opening: [{ spell: 1248420, stacks: 1 }, { spell: 17538, stacks: 1 }] }),
    withActor(20, { flaskAtPull: { spell: 17628, seen: -10, until: 3600, origin: 'previous' } }),
    withActor(30, { opening: [] }),
    withActor(40, {}),
  ])
  for (const prep of [stats.prep, stats.members[0].prep]) {
    assert.deepEqual(prep.known, { flask: 3, elixir: 2, food: 2 })
    assert.deepEqual([prep.flask, prep.elixir, prep.food], [1, 1, 1])
  }
})
