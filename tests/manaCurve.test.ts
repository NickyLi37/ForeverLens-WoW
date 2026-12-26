import test from 'node:test'
import assert from 'node:assert/strict'
import { manaSeries, manaMarkers, nearestMana } from '../src/manaCurve.ts'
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
  const { points, low } = manaSeries(f, actor)
  assert.equal(low?.t, 4)
  assert.deepEqual(points.filter(p => p.start).map(p => p.t), [1,4,12.1,14,16,17,18])
  assert.equal(nearestMana(points, 0).t, 1)
  assert.equal(nearestMana(points, 2.8).t, 2)
  assert.equal(nearestMana(points, 40).t, 18)
})

test('Consumable markers deduplicate via the report, preserve exact time and never invent a mana reading', () => {
  const { f, actor } = example([point(1, 800), point(4, 200), point(6, 800)])
  const gain = (t: number, spellId: number, waste = 0) =>
    ({ t, spellId, spell: 'Mana', src: actor.id, dst: actor.id, amount: 600, waste })
  f.mana = [gain(6,17531), gain(6,17531), gain(7,27869), gain(8,16666), gain(9,25894,5)]
  const row = manaReport(f).members[0], series = manaSeries(f, actor)
  const all = manaMarkers(series,row,0,false)
  assert.deepEqual(all.map(m => m.t), [4,6,7,8])
  assert.equal(all[1].sample?.power, 800)
  assert.equal(all[2].sample, undefined)
  assert.deepEqual(manaMarkers(series,row,0,true).map(m => m.t), [4,6,7,8,9])
  assert.deepEqual(manaMarkers(series,row,27869,false).map(m => m.t), [4,7])
  assert.equal(row.amount, 2400)
})
test('Spending-only periods stay inspectable, restricted samples have no curve', () => {
  const { f, actor } = example([point(1, 1400), point(2, 600)])
  assert.equal(manaReport(f).members[0].observed?.rise, 0)
  actor.samples = [point(1, 0, {power: undefined}), point(5, 0, {cap: 0})]
  assert.deepEqual(manaSeries(f,actor).points, [])
  assert.equal(manaReport(f).members.length, 0)
})

test('Mana gained across sparse samples is disclosed but never turned into a logged source', () => {
  const { f, actor } = example([point(1, 500), point(6, 1457), point(7, 1557)])
  assert.equal(manaSeries(f,actor).points[1].start, true)
  const row = manaReport(f).members[0]
  assert.equal(row.observed?.acrossGaps, 957)
  assert.equal(row.observed?.rise, 1057)
  assert.equal(row.amount, 0)
})
