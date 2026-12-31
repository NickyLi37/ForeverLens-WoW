import test from 'node:test'
import assert from 'node:assert/strict'
import { roster } from '../src/analysis.ts'
import { carriedFirst, dispelSummary } from '../src/dispels.ts'
import { guides } from '../src/guidebook.ts'
import type { Actor, EventKind, Fight, LogEvent } from '../src/model.ts'

const boss = 'Creature-0-0-0-0-91000-00000000AA'
const team = ['a', 'b', 'c', 'd', 'e'].map((k) => 'Player-1-' + k)
const [a, b, c, d, healer] = team
const actor = (id: string, kind: Actor['kind']): Actor => ({ id, name: id, kind, samples: [] })
const fight = (encounter: number, events: LogEvent[], duration = 100): Fight => ({
  id: 'x',
  file: 'x.txt',
  zone: '',
  encounter,
  name: 'Boss',
  started: '2026-01-01T00:00:00.000',
  duration,
  difficulty: 0,
  size: 10,
  result: 'kill',
  actors: [actor(boss, 'boss'), ...team.map((id) => actor(id, 'player'))],
  events: events.sort((x, y) => x.t - y.t),
  advanced: true,
})
const line = (t: number, kind: EventKind, dst: string, more: Partial<LogEvent>): LogEvent => ({
  t,
  kind,
  src: boss,
  dst,
  spell: '毁灭凋零',
  spellId: 1292328,
  ...more,
})
const on = (t: number, dst: string, more: Partial<LogEvent> = {}) =>
  line(t, 'debuff', dst, { aura: 'debuff', ...more })
const off = (t: number, dst: string, more: Partial<LogEvent> = {}) =>
  line(t, 'remove', dst, { aura: 'debuff', ...more })
const cure = (t: number, dst: string, extraId = 1292328, extra = '毁灭凋零') =>
  line(t, 'dispel', dst, { src: healer, spell: '清洁术', spellId: 4987, extra, extraId, aura: 'debuff' })
const summary = (f: Fight) => dispelSummary(f, roster(f, true))

test('每种减益一行：驱散次数、中位、最慢，未驱散的按结束方式分开', () => {
  const f = fight(3489, [
    ...team.map((id) => on(10, id)),
    cure(12, a), off(12, a),
    cure(14, b), off(14, b),
    cure(20, c), off(20.02, c),
    // A totem leaves no line of a dispel. The last one runs its fifteen seconds.
    off(11, d),
    off(25, healer),
    on(40, a), { ...line(43, 'death', a, {}), src: '', spell: '', spellId: undefined }, off(43, a),
    on(90, b),
  ])
  const [row, ...rest] = summary(f)
  assert.equal(rest.length, 0)
  assert.deepEqual(
    [row.id, row.kind, row.done, row.median, row.slowest?.toFixed(2), row.missed, row.carried],
    [1292328, 'poison', 3, 4, '10.02', 4, false],
  )
  assert.deepEqual(row.left, { gone: 1, expired: 1, dead: 1, open: 1 })
  assert.deepEqual(row.entries.map((e) => e.end), [
    'gone', 'dispelled', 'dispelled', 'dispelled', 'expired', 'dead', 'open',
  ])
})

test('持续驱散没有驱散记录也算驱散，去掉一层的只计次数不计时间', () => {
  const mycosis = { spell: '真菌感染', spellId: 1258971 }
  const abolish = { spell: '驱除疾病', spellId: 552, src: healer }
  const f = fight(3344, [
    on(10, a, mycosis),
    line(12, 'buff', a, { ...abolish, aura: 'buff' }),
    off(17, a, mycosis),
    line(32, 'remove', a, { ...abolish, aura: 'buff' }),
    on(40, b, mycosis),
    cure(44, b, 1258971, '真菌感染'),
    off(60, b, mycosis),
  ])
  const [row] = summary(f)
  assert.deepEqual([row.done, row.median, row.missed, row.carried], [2, 7, 1, true])
  assert.deepEqual(row.left, { gone: 1 })
})

test('攻略要驱而没人驱的也列出来，其他没人驱的减益不列', () => {
  const roots = { spell: '纠缠根须', spellId: 1250381 }
  const other = { spell: '无关减益', spellId: 90003 }
  const f = fight(3337, [on(10, a, roots), off(19, a, roots), on(10, b, other), off(19, b, other)])
  const rows = summary(f)
  assert.deepEqual(rows.map((r) => [r.id, r.done, r.missed, r.median]), [[1250381, 0, 1, undefined]])
  assert.deepEqual(rows[0].left, { expired: 1 })
  // Another boss does not ask for it.
  assert.deepEqual(summary(fight(3489, f.events)), [])
})

test('先跑位再驱散的减益都在技能卡上，卡上写明先离开', () => {
  const cards = Object.values(guides).flatMap((g) => g.mechanics ?? [])
  const marked = cards.filter((card) => card.ids?.some(carriedFirst))
  assert.ok(marked.length >= 6)
  for (const { name, tags, how } of marked) {
    assert.ok(tags?.includes('dispel'), name[0])
    assert.match(how[0], /出人群|跑|带去|场边/, name[0])
  }
  // These are taken off where the member stands.
  for (const id of [1292328, 1289435, 1272973, 1290729, 1313152, 1250381, 1269624])
    assert.ok(!carriedFirst(id), String(id))
})
