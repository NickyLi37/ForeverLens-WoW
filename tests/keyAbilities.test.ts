import test from 'node:test'
import assert from 'node:assert/strict'
import { roster } from '../src/analysis.ts'
import { keyAbilities, wantsAbilities } from '../src/keyAbilities.ts'
import type { Actor, EventKind, Fight, LogEvent } from '../src/model.ts'

const log = (t: number, kind: EventKind, spell: string, src: string, dst = '', more: Partial<LogEvent> = {}): LogEvent =>
  ({ t, kind, spell, src, dst, ...more })
const fight = (events: LogEvent[], more: Partial<Fight> = {}): Fight => ({
  id: 'run', file: 'generated', zone: '斯坦索姆', mapId: 329, encounter: 484, name: '瑞文戴尔男爵',
  started: '2026-01-01', duration: 80, difficulty: 1, size: 5, result: 'kill', advanced: true, events,
  actors: ['boss', 'add', 'other', 'a', 'b', 'c'].map((id): Actor => ({
    id, name: id, samples: [], kind: id === 'boss' ? 'boss' : id === 'add' || id === 'other' ? 'enemy' : 'player',
  })),
  ...more,
})
const read = (f: Fight) => keyAbilities(f, roster(f, true))

test('关键技能写施放次数、命中人数和阵亡，同名技能的读条、伤害和光环合成一行', () => {
  const rows = read(fight([
    log(3, 'cast', '暗影箭', 'boss', 'a', { spellId: 1 }),
    log(3.4, 'damage', '暗影箭', 'boss', 'a', { spellId: 2, amount: 100 }),
    log(9, 'cast', '暗影箭', 'boss', 'b', { spellId: 1 }),
    log(9.4, 'damage', '暗影箭', 'boss', 'b', { spellId: 2, amount: 900 }),
    log(9.5, 'death', '', '', 'b'),
    // One use for each of its targets, all at once.
    log(20, 'cast', '顺劈斩', 'boss', 'a', { spellId: 3 }),
    log(20, 'cast', '顺劈斩', 'boss', 'c', { spellId: 3 }),
    log(20, 'damage', '顺劈斩', 'boss', 'a', { spellId: 3, amount: 50 }),
    // An aura was never cast in the log.
    log(1, 'debuff', '邪恶光环', 'boss', 'a', { spellId: 4 }),
    log(30, 'damage', '近战攻击', 'boss', 'a', { amount: 5000 }),
    log(31, 'cast', '暗影箭', 'c', 'boss', { spellId: 9 }),
  ]))
  assert.deepEqual(rows.map((u) => [u.spell, u.casts, u.people, u.deaths, u.kicked, u.missed]), [
    ['暗影箭', 2, 2, 1, undefined, undefined],
    ['顺劈斩', 1, 1, 0, undefined, undefined],
    ['邪恶光环', undefined, 1, 0, undefined, undefined],
  ])
  assert.deepEqual([rows[0].spellId, rows[0].ids, rows[0].first], [1, [1, 2], 3])
})

test('漏断只算本场被打断过的那个敌人，没人打断过的技能不写 0', () => {
  const cast = (t: number, src: string, done: LogEvent) => [log(t, 'start', '治疗波', src, '', { spellId: 7 }), done]
  const kick = (t: number, src: string) => log(t, 'interrupt', '脚踢', 'a', src, { spellId: 1766, extra: '治疗波', extraId: 7 })
  const heal = (t: number, src: string) => log(t, 'cast', '治疗波', src, src, { spellId: 7 })
  const pack = { result: 'pack' as const, encounter: 0, name: '骷髅' }
  const [row] = read(fight([
    ...cast(1, 'add', kick(2, 'add')), ...cast(5, 'add', heal(7, 'add')), ...cast(9, 'other', heal(11, 'other')),
  ], pack))
  assert.deepEqual([row.casts, row.kicked, row.missed], [2, 1, 1])
  // Nobody ever interrupted it, and no guide of the dungeon names it: nothing to say.
  assert.deepEqual(read(fight(cast(5, 'add', heal(7, 'add')), pack)), [])
})

test('刚起手就被打断的和引导到一半被打断的都算打断，次数不重复', () => {
  const pack = { result: 'pack' as const, encounter: 0, name: '骷髅' }
  const stop = (t: number, spell: string, extraId: number, src = 'a') =>
    log(t, 'interrupt', '脚踢', src, 'add', { spellId: 1766, extra: spell, extraId })
  const bolt = (t: number, kind: EventKind) => log(t, kind, '寒冰箭', 'add', '', { spellId: 7 })
  const rows = read(fight([
    bolt(1, 'start'), log(1.02, 'cast', '激怒', 'add', '', { spellId: 9 }), stop(1.05, '寒冰箭', 7),
    bolt(8, 'start'), bolt(10, 'cast'),
    // The log has a channel as cast when it begins.
    log(20, 'cast', '宁静', 'add', '', { spellId: 8 }), stop(21, '宁静', 8),
    log(40, 'cast', '宁静', 'add', '', { spellId: 8 }),
    // Two enemies break each other's spells at times. That is not the work of the group.
    bolt(50, 'start'), stop(51, '寒冰箭', 7, 'other'),
  ], pack))
  assert.deepEqual(rows.map((u) => [u.spell, u.casts, u.kicked, u.halted, u.missed]), [
    ['宁静', 2, 1, undefined, undefined],
    ['寒冰箭', 1, 1, 1, 1],
  ])
})

test('攻略没有点名的技能按伤害补到五行，最多八行。写了机制卡的首领不用这张表', () => {
  const hits = Array.from({ length: 12 }, (_, i) => [
    log(i, 'cast', '技能' + i, 'boss', 'a', { spellId: 100 + i }),
    log(i, 'damage', '技能' + i, 'boss', 'a', { spellId: 100 + i, amount: 100 * i }),
  ])
  assert.deepEqual(read(fight(hits.flat())).map((u) => u.spell).sort(),
    ['技能10', '技能11', '技能7', '技能8', '技能9'])
  const crew = hits.map((_, i): Actor => ({ id: 'p' + i, name: 'p' + i, kind: 'player', samples: [] }))
  const deaths = hits.flatMap(([, hit], i) => [{ ...hit, dst: 'p' + i }, log(hit.t + 0.1, 'death', '', '', 'p' + i)])
  const deadly = fight(deaths)
  assert.equal(read({ ...deadly, actors: [...deadly.actors, ...crew] }).length, 8)
  assert.deepEqual([fight([]), fight([], { result: 'pack' }), fight([], { encounter: 3490, mapId: 3052 })].map(wantsAbilities),
    [true, true, false])
})
