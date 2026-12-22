import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  analyze,
  auraPeriods,
  buckets,
  defaults,
  parseTime,
  resourcePlot,
  showTime,
} from '../src/insights.ts'
import { roster } from '../src/analysis.ts'
import { snapshot } from '../src/attempts.ts'
import { evidence } from '../src/evidence.ts'
import type { LogEvent, Sample } from '../src/model.ts'
import { parseLog } from '../src/parser.ts'
import { raidLog } from './fixture.ts'

const f = parseLog(raidLog(20), 'synthetic.txt').fights[0]
const r = roster(f, true)
const owner = r.team[0].id,
  target = r.team.at(-1)!.id
const pet = f.actors.find((a) => a.kind === 'pet')!.id

test('专项分析以 GUID 筛选，合并或拆分宠物不改变团队总计', () => {
  const query = { ...defaults(f), group: 'src' as const }
  const all = analyze(f, r, query)
  assert.equal(all.total.value, 29335)
  assert.equal(all.rows.find((a) => a.identity === owner)?.value, 1535)
  assert.equal(all.rows.length, 20)
  const split = analyze(f, r, { ...query, mergePets: false })
  assert.equal(split.total.value, all.total.value)
  assert.equal(split.rows.find((a) => a.identity === pet)?.value, 35)
  assert.equal(analyze(f, r, { ...query, src: pet }).total.value, 35)
  assert.equal(analyze(f, r, { ...query, src: owner, mergePets: false }).total.value, 1500)
  assert.equal(analyze(f, r, { ...query, text: '90001 队员 01' }).total.value, 1500)
  assert.equal(analyze(f, r, { ...query, text: '同名' }).rows.length, 0)
})
test('区间使用精确毫秒，计入左右端点，图表在终点不丢命中', () => {
  assert.equal(parseTime('01：02.208'), 62.208)
  assert.equal(parseTime('2.2'), 2.2)
  assert.equal(showTime(62.208), '01:02.208')
  assert.ok(Number.isNaN(parseTime('1:60')))
  assert.ok(Number.isNaN(parseTime('-1')))
  const q = { ...defaults(f), from: 2.001, to: 2.208 }
  const first = analyze(f, r, q)
  assert.equal(first.total.value, 2035)
  const hist = buckets(first.lines, q, q.to)
  assert.equal(hist.points.at(-1)?.value, 2035)
  assert.equal(hist.peak, 2035)
})
test('治疗、过量、吸收三种口径独立，机制及协作记录可按目标查询', () => {
  const query = defaults(f, 'heal')
  const shield: LogEvent = {
    t: 6,
    kind: 'absorb',
    src: owner,
    dst: target,
    amount: 60,
    spell: '护盾',
  }
  const augmented = { ...f, events: [shield, ...f.events].sort((a, b) => a.t - b.t) }
  assert.equal(analyze(augmented, r, query).total.value, 300)
  assert.equal(analyze(augmented, r, { ...query, facet: 'over' }).total.value, 200)
  assert.equal(analyze(augmented, r, { ...query, facet: 'absorb' }).total.value, 60)
  const mech = analyze(f, r, defaults(f, 'mechanic'))
  assert.equal(mech.total.targets.size, 1)
  assert.equal(mech.total.damage, 3500)
  assert.equal(mech.total.debuffs, 1)
  const utility = analyze(f, r, defaults(f, 'utility'))
  assert.equal(utility.total.value, 2)
  assert.equal(analyze(f, r, { ...defaults(f, 'utility'), dst: target }).total.value, 1)
  assert.equal(analyze(f, r, { ...defaults(f, 'casts'), src: '@boss' }).total.value, 2)
  assert.equal(
    analyze(f, r, { ...defaults(f, 'casts'), facet: 'start', src: '@boss' }).total.value,
    2,
  )
  assert.equal(
    analyze(augmented, r, { ...defaults(f, 'life'), facet: 'death' }).rows[0].key,
    target,
  )
  assert.equal(
    analyze(augmented, r, { ...defaults(f, 'life'), facet: 'danger' }).rows[0].lowest?.fraction,
    0,
  )
})
test('光环切窗前配对，叠层和刷新不重复计时，并集不超过时段宽度', () => {
  const aura = (t: number, kind: 'buff' | 'remove', dst = owner, extra?: string): LogEvent => ({
    t,
    kind,
    src: owner,
    dst,
    spell: '光环',
    spellId: 101,
    extra,
    aura: 'buff',
  })
  const fixture = {
    ...f,
    events: [
      aura(1, 'buff'),
      aura(3, 'buff', owner, '刷新'),
      aura(3.5, 'buff', owner, '3 层'),
      aura(4, 'buff', target),
      aura(7, 'remove'),
      aura(10, 'remove', target),
    ],
  }
  const periods = auraPeriods(fixture)
  assert.equal(periods.length, 2)
  assert.equal(periods[0].updates, 2)
  assert.equal(periods[0].stacks, 3)
  const q = defaults(fixture, 'aura')
  assert.equal(analyze(fixture, r, q).total.coverage, 9)
  assert.equal(analyze(fixture, r, { ...q, to: 8, from: 3 }).total.coverage, 5)
  assert.equal(analyze(fixture, r, { ...q, dst: target, from: 6, to: 8 }).rows[0].coverage, 2)
  assert.equal(analyze(fixture, r, q).total.approximate, false)
  const partial = {
    ...f,
    events: [aura(2, 'remove'), aura(6, 'buff'), { ...aura(11, 'remove'), kind: 'death' as const }],
  }
  const stats = analyze(partial, r, defaults(partial, 'aura'))
  assert.equal(stats.total.approximate, true)
  assert.equal(stats.total.coverage, 7)
  assert.equal(stats.lines[0].span?.missingStart, true)
  assert.equal(stats.lines[1].span?.missingEnd, true)
})
test('光环仅在来源可唯一确定时配对缺失施法者的移除，切窗和同毫秒变化不产生零时长覆盖', () => {
  const gain: LogEvent = {
    t: 3,
    src: owner,
    dst: target,
    spellId: 101,
    spell: '光环',
    kind: 'buff',
    aura: 'buff',
  }
  const loss: LogEvent = { ...gain, t: 5, kind: 'remove' }
  for (const [src, end] of [
    [owner, ''],
    ['', owner],
  ]) {
    const fixture = {
      ...f,
      events: [
        { ...gain, src },
        { ...loss, src: end },
      ],
    }
    const spans = auraPeriods(fixture)
    assert.deepEqual(
      spans.map((s) => [s.first, s.last]),
      [[3, 5]],
    )
    assert.equal(spans[0].begin, fixture.events[0])
    assert.equal(spans[0].finish, fixture.events[1])
    assert.equal(
      analyze(fixture, r, { ...defaults(fixture, 'aura'), from: 4, to: 4 }).lines.length,
      0,
    )
  }
  const many = auraPeriods({ ...f, events: [gain, { ...gain, src: target }, { ...loss, src: '' }] })
  assert.equal(many.length, 2)
  assert.ok(many.every((s) => s.missingEnd))
  assert.equal(auraPeriods({ ...f, events: [gain, { ...loss, t: gain.t }] }).length, 0)
  const foreign = auraPeriods({ ...f, events: [gain, { ...loss, src: target }] })
  assert.equal(foreign.length, 2)
  assert.equal(foreign.find((s) => s.begin.src === owner)?.missingEnd, true)
})
test('生命与资源缺失不补零，长间隔和资源切换断开折线', () => {
  const base: Sample = {
    t: 0,
    x: 1,
    y: 1,
    hp: 24,
    max: 100,
    facing: 0,
    power: 50,
    cap: 100,
    resource: 0,
  }
  const chart = resourcePlot(
    [
      base,
      { ...base, t: 1, resource: 1, cap: 1000, power: 0 },
      { ...base, t: 2, power: undefined },
      { ...base, t: 10 },
    ],
    10,
  )
  assert.equal(chart.points[1].powerY, 74)
  assert.equal(chart.points[2].powerY, undefined)
  assert.equal(chart.powerIds, '法力 / 怒气')
  assert.equal(chart.hp.split('M').length - 1, 2)
  assert.equal(chart.power.split('M').length - 1, 3)
})

test('机制分析与尝试对比共享命中范围，排除降层、普攻与一般自伤，保留同化伤害', () => {
  const boss = f.actors.find((a) => a.kind === 'boss')!.id
  const effect = {
    src: boss,
    dst: target,
    spell: '示例减益',
    spellId: 123,
    kind: 'debuff' as const,
  }
  const pool = {
    src: target,
    dst: target,
    taken: target,
    kind: 'damage' as const,
    spellId: 1269532,
    spell: '同化',
    amount: 375,
  }
  const events: LogEvent[] = [
    { ...effect, t: 1 },
    { ...effect, t: 2, extra: '2 层' },
    { ...effect, t: 3, extra: '1 层', stackDown: true },
    { ...effect, t: 3.5, kind: 'miss' },
    { ...pool, t: 4, src: boss, spellId: 6603, spell: 'Melee' },
    { ...pool, t: 5, spellId: 124 },
    { ...pool, t: 6 },
    { ...pool, t: 7, src: owner },
    { ...pool, t: 8, src: boss, spell: '场地', spellId: 125, periodic: true },
  ]
  const fight = { ...f, encounter: 3349, events }
  const q = defaults(fight, 'mechanic')
  const hits = (facet: string) => analyze(fight, r, { ...q, facet }).lines.map(({ e }) => e.t)
  assert.deepEqual(hits(''), [1, 2, 6, 8])
  assert.deepEqual(hits('debuff'), [1, 2])
  assert.deepEqual(hits('damage'), [6, 8])
  assert.deepEqual(hits('miss'), [3.5])
  assert.equal(snapshot(fight, 7, true).stats.mechanics, 3)
  assert.equal(snapshot(fight, f.duration, true).stats.mechanics, hits('').length)
  assert.equal(analyze({ ...fight, encounter: 1 }, r, q).lines.length, 3)
})

test('同一秒的后续治疗和前一次阵亡记录不重复计入下次死亡回顾', () => {
  const boss = f.actors.find((a) => a.kind === 'boss')!.id
  const hit = { src: boss, dst: target, spell: '模拟伤害', kind: 'damage' as const, taken: target }
  const death = { src: '', dst: target, spell: '', kind: 'death' as const }
  const events: LogEvent[] = [
    { ...hit, t: 1, amount: 1000 },
    { ...death, t: 2 },
    { ...death, t: 3, kind: 'resurrect', src: owner },
    { ...hit, t: 4, amount: 500 },
    { ...death, t: 5, kind: 'heal', src: owner, amount: 200 },
    { ...death, t: 5, kind: 'absorb', src: owner, amount: 100 },
    { ...hit, t: 5, amount: 1500 },
    { ...death, t: 5 },
    { ...death, t: 5, kind: 'heal', src: owner, amount: 700 },
  ]
  const fight = { ...f, events }
  const expected = [
    [1000, 0, 0],
    [2000, 200, 100],
  ]
  assert.deepEqual(
    snapshot(fight, 8, true).deaths.map((d) => [d.damage, d.healing, d.shield]),
    expected,
  )
  assert.deepEqual(
    evidence(fight, {}, '阵亡').deaths.map((d) => [d.taken, d.healing, d.absorb]),
    expected,
  )
})
