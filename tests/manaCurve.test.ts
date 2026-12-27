import test from 'node:test'
import assert from 'node:assert/strict'
import { manaOverflows, manaSeries, manaUses, markAxis, nearestMana } from '../src/manaCurve.ts'
import { manaReport } from '../src/mana.ts'
import type { Actor, Fight, Sample } from '../src/model.ts'

const point = (t: number, power: number, attrs: Partial<Sample> = {}): Sample =>
  ({ t, power, cap: 2000, resource: 0, hp: 100, max: 100, x: 0, y: 0, facing: 0, ...attrs })
function example(samples: Sample[]) {
  const actor: Actor = { name: 'Mage', id: 'Player-1', kind: 'player', samples }
  const f: Fight = {
    id: 'one', name: 'Boss', encounter: 1, zone: 'Example', file: 'example.txt',
    size: 5, difficulty: 1, advanced: true, result: 'kill', started: '2026-01-01T10:00:00', duration: 40,
    actors: [actor], events: [], mana: [],
  }
  return { actor, f }
}

test('Mana curve keeps genuine zero and breaks on death, changed cap, missing mana or long gaps', () => {
  const { f, actor } = example([
    point(-1, 5), point(1, 1400), point(2, 600), point(3, 0, { hp: 0 }),
    point(4, 0), point(8, 800), point(12.1, 1650), point(13, 2500),
    point(14, 1200), point(15, 1, { resource: 1 }), point(16, 1000), point(17, 500, { cap: 1500 }),
    point(18, 1200, { cap: 1500 }), point(41, 0),
  ])
  f.events.push({ t: 17.5, kind: 'death', dst: actor.id, src: '', spell: '' })
  const { points, breaks, low } = manaSeries(f, actor)
  assert.equal(low?.t, 4)
  assert.deepEqual(points.filter(p => p.start).map(p => p.t), [1,4,12.1,14,16,17,18])
  assert.deepEqual(points.filter(p => p.gap).map(p => p.t), [12.1])
  assert.deepEqual(breaks, [{ from: 8, to: 12.1, rise: 850 }])
  assert.equal(nearestMana(points, 0).t, 1)
  assert.equal(nearestMana(points, 2.8).t, 2)
  assert.equal(nearestMana(points, 40).t, 18)
})

test('Uses get an icon on the axis, small ticks only when their source is chosen', () => {
  const { f, actor } = example([point(1, 800), point(4, 200), point(6, 800)])
  const gain = (t: number, spellId: number, amount: number, waste = 0) =>
    ({ t, spellId, spell: 'Mana', src: actor.id, dst: actor.id, amount, waste })
  // Night Dragon's Breath and Lily Root are eaten like a potion is drunk.
  f.mana = [gain(6,17531,600), gain(6,17531,600), gain(7,27869,600), gain(8,16666,600), gain(9,25894,36,5),
    gain(10,15701,20), gain(11,18832,20), gain(12,450554,60), gain(13,20353,59)]
  const [row] = manaReport(f).members
  assert.deepEqual(manaUses(row, 2000).map(g => g.t), [6,7,8,10,11,12])
  assert.deepEqual(manaUses(row, 2000, 25894).map(g => g.t), [9])
  assert.deepEqual(manaOverflows(row).map(g => g.t), [9])
  assert.deepEqual(manaOverflows(row, 17531), [])
  assert.equal(row.amount, 1995)
})

test('Icons on the axis never touch, and none of the gains behind them is lost', () => {
  const { f, actor } = example([point(1, 800)])
  f.mana = [2, 2.4, 3, 9, 20, 20.5, 21, 39].map(t =>
    ({ t, spellId: 31818, spell: 'Life Tap', src: actor.id, dst: actor.id, amount: 400, waste: 0 }))
  const gains = manaUses(manaReport(f).members[0], 2000)
  for (const width of [360, 540, 1200]) {
    const marks = markAxis(gains, t => t / f.duration * width)
    assert.equal(marks.flatMap(m => m.gains).length, gains.length)
    marks.slice(1).forEach((m, i) => {
      const left = marks[i]
      assert.ok(m.x - left.x >= 24 + (left.gains.length > 1 ? 14 : 0), width + ' ' + m.x)
    })
  }
})

test('Spending-only periods stay inspectable, restricted samples have no curve', () => {
  const { f, actor } = example(Array.from({ length: 20 }, (_, i) => point(1 + 2 * i, 1400 - 40 * i)))
  assert.deepEqual(manaReport(f).members[0].observed, { seconds: 38, total: 0, rest: 0 })
  actor.samples = [point(1, 0, {power: undefined}), point(5, 0, {cap: 0})]
  assert.deepEqual(manaSeries(f,actor).points, [])
  assert.equal(manaReport(f).members.length, 0)
})

test('Mana gained between two distant samples counts, the time between them does not', () => {
  const later = Array.from({ length: 17 }, (_, i) => point(7 + 2 * i, 1557))
  const { f, actor } = example([point(1, 500), point(6, 1457), ...later])
  assert.deepEqual(manaSeries(f,actor).breaks, [{ from: 1, to: 6, rise: 957 }])
  const [row] = manaReport(f).members
  assert.deepEqual(row.observed, { seconds: 33, total: 1057, rest: 1057 })
  assert.equal(row.amount, 0)
})
