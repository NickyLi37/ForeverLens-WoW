import test from 'node:test'
import assert from 'node:assert/strict'
import type { Fight, LogEvent } from '../src/model.ts'
import { parseLog } from '../src/parser.ts'
import { roster, summarize, metrics } from '../src/analysis.ts'
import { findEvents } from '../src/finder.ts'
import { hazardLog, raidLog } from './fixture.ts'
import {
  playerStats,
  groupEntries,
  series,
  deathPacket,
  supportEvents,
  precursor,
} from '../src/playerStats.ts'
const f = parseLog(raidLog(20), 'generated.txt').fights[1]
const r = roster(f, true)
const first = r.team[0].id,
  healer = r.team[4].id,
  victim = r.team.at(-1)!.id
test('个人统计包含召唤物，技能、目标与事件查找能回到同一批记录', () => {
  const summary = summarize(f)
  for (const actor of r.team)
    for (const metric of metrics) {
      const row = playerStats(f, r, actor.id, metric, [0, f.duration], 'skill')
      assert.equal(row.total, summary.rows.get(actor.id)?.[metric] || 0)
      assert.equal(row.team, summary.total[metric])
      const matching = findEvents(f, r, {
        credit: actor.id,
        kind: metric === 'damage' ? 'out' : metric,
      })
      assert.deepEqual(row.entries, matching)
      for (const group of [row.rows, groupEntries(row.entries, 'unit', metric)]) {
        assert.equal(
          group.reduce((n, v) => n + v.total, 0),
          row.total,
        )
      }
    }
  const hero = playerStats(f, r, first, 'damage', [0, f.duration], 'skill')
  assert.equal(hero.total, 1535)
  assert.equal(hero.pet, 35)
  assert.equal(hero.rows[0].casts, 15)
  assert.equal(hero.rows[0].count, 15)
  const clipped = playerStats(f, r, first, 'damage', [2, 2.001], 'skill')
  assert.equal(clipped.total, 100)
  assert.equal(clipped.rows[0].casts, 1)
})
test('没有来源的一行在事件查找里只对应自己的记录', () => {
  const pull = parseLog(hazardLog(), 'generated.txt').fights[0]
  const names = roster(pull, true)
  const member = names.team[1].id
  const taken = playerStats(pull, names, member, 'taken', [0, pull.duration], 'unit')
  const row = taken.rows.find((x) => x.unit === '')!
  assert.deepEqual([row.count, row.total], [3, 3790])
  const query = { kind: 'taken', src: '@none' }
  assert.deepEqual(findEvents(pull, names, { ...query, credit: member }), row.entries)
  const all = findEvents(pull, names, query)
  assert.deepEqual([all.length, all.every((e) => !e.src && !!e.taken)], [6, true])
  // A named source still finds its own events only.
  assert.ok(findEvents(pull, names, { src: member }).every((e) => e.src === member))
})
test('HPS 受疗和护盾分列，零有效治疗保留过量，技能 ID 和目标 GUID 独立', () => {
  const heal = f.events.find((e) => e.heal === healer)!
  const copy: Fight = {
    ...f,
    events: [
      heal,
      { ...heal, t: 10, crit: true, amount: 0, excess: 500, spellId: 860 },
      { ...heal, t: 11, amount: 300, excess: 0, periodic: true, dst: first },
      { ...heal, t: 12, kind: 'absorb', amount: 200, heal: undefined, excess: undefined },
    ],
  }
  const out = playerStats(copy, r, healer, 'heal', [0, 12], 'skill')
  assert.deepEqual(
    [out.total, out.excess, out.periodic, out.count, out.crit, out.rows.length],
    [600, 700, 300, 3, 1, 2],
  )
  const received = playerStats(copy, r, victim, 'received', [0, 12], 'unit')
  assert.equal(received.total, 300)
  assert.equal(received.rows[0].unit, healer)
  assert.equal(playerStats(copy, r, healer, 'absorb', [0, 12], 'skill').total, 200)
  assert.equal(groupEntries(out.entries, 'unit', 'heal').length, 2)
})
test('图表计入终点，不重复计算整秒边界', () => {
  const e = f.events[0]
  const result = series(
    [
      { ...e, t: 0, amount: 100 },
      { ...e, t: 1, amount: 101 },
      { ...e, t: 2, amount: 11 },
    ],
    2,
  )
  assert.deepEqual(
    result.bars.map((b) => b.total),
    [100, 112],
  )
  assert.equal(result.peak, 112)
})
test('阵亡面板截取本次死亡前 8 秒，隔离此前阵亡和同毫秒后续事件', () => {
  const d = r.deaths[0]
  const real = deathPacket(f, d)
  assert.equal(real.last?.spell, '裂地')
  assert.equal(real.damage, 3200)
  assert.equal(real.heal, 300)
  const event = (t: number, kind: LogEvent['kind'], amount = 0): LogEvent => ({
    src: healer,
    dst: d.dst,
    t,
    kind,
    amount,
    spell: '效果',
  })
  const list: LogEvent[] = [
    event(11, 'damage', 600),
    event(12, 'death'),
    event(13, 'heal', 25),
    event(14, 'absorb', 300),
    { ...event(16, 'damage'), extra: '即死' },
    d,
    event(d.t, 'heal', 900),
  ]
  const hit = deathPacket({ ...f, events: list }, d)
  assert.deepEqual(
    [hit.last?.extra, hit.damage, hit.heal, hit.absorb, hit.from],
    ['即死', 0, 25, 300, 12],
  )
  assert.equal(deathPacket({ ...f, events: [d] }, d).last, undefined)
})
test('团队打断与驱散排除敌方，关联前序读条和光环须匹配技能 ID', () => {
  const good = supportEvents(r, 'interrupt')[0],
    clean = supportEvents(r, 'dispel')[0]
  assert.equal(precursor(f, good)?.t, 4.2)
  assert.equal(precursor(f, clean)?.t, 8.51)
  const hostile = { ...good, src: good.dst, dst: good.src }
  assert.equal(supportEvents({ ...r, tools: [good, hostile] }, 'interrupt').length, 1)
  const other = { ...good, extraId: 11111 }
  assert.equal(
    precursor({ ...f, events: [...f.events.filter((e) => e.t < good.t), other] }, other),
    undefined,
  )
})
