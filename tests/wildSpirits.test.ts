import test from 'node:test'
import assert from 'node:assert/strict'
import { exportRoster, roster } from '../src/analysis.ts'
import { attemptsTonight } from '../src/night.ts'
import { spiritTransfer } from '../src/addonTransfer.ts'
import type { Fight } from '../src/model.ts'
import { nameless } from '../src/nameless.ts'
import { parseLog } from '../src/parser.ts'
import { spiritReport } from '../src/wildSpirits.ts'
import { spiritLog } from './spiritLog.ts'

const { fights } = parseLog(spiritLog(), 'synthetic.txt')
const f = fights[1]
const view = roster(f, false)

test('simultaneous detonations stay with their own spawn and final fixate', () => {
  const data = spiritReport(f)!
  assert.equal(data, spiritReport(f))
  assert.deepEqual([data.summoned, data.observed, data.multi, data.unknown, data.damaged], [5, 5, 1, 1, 3])
  assert.equal(data.damage, 3423 + 605 + 2345)
  const [one, two, lost, cast] = data.blasts
  assert.deepEqual(data.blasts.map((b) => b.number), [1, 2, 3, 4])
  assert.equal(one.t, two.t)
  assert.notEqual(one.id, two.id)
  assert.deepEqual(one.history.map((x) => x.who), ['Player-1-1', 'Player-1-2'])
  assert.equal(one.target?.who, 'Player-1-2')
  assert.ok(one.target?.applied)
  assert.equal(two.target?.who, 'Player-1-3')
  assert.deepEqual(one.hits, [
    { who: 'Player-1-1', amount: 2004, lethal: false },
    { who: 'Player-1-4', amount: 1419, lethal: true },
  ])
  assert.equal(one.misses[0].dst, 'Player-1-3')
  assert.equal(two.hits[0].who, 'Player-1-2')
  assert.equal(lost.target, undefined)
  assert.equal(lost.history.length, 1)
  assert.equal(lost.misses.length, 1)
  assert.equal(lost.hits.length, 0)
  assert.equal(cast.target?.applied, false)
  assert.equal(cast.hits.length, 1)
  assert.equal(cast.target?.who, 'Player-1-5')
})

test('a dropped aura, an unrelated creature or an unrelated encounter cannot supply a target', () => {
  assert.equal(spiritReport({ ...f, encounter: 1 }), null)
  const noSpirit = { ...f, events: f.events.map((e) => ({
    ...e, src: e.src.replace('-256654-', '-123-'), dst: e.dst.replace('-256654-', '-123-'),
  })) }
  assert.equal(spiritReport(noSpirit)?.observed, 0)
  const partial = { ...f, events: f.events.filter((e) => e.spellId === 1269508) }
  const data = spiritReport(partial)!
  assert.equal(data.unknown, 4)
  assert.equal(data.summoned, 0)
  assert.equal(data.damage, spiritReport(f)?.damage)
  assert.equal(spiritTransfer({ ...f, events: [] }, view), undefined)
})

test('copying to the addon strips identity by default, with explicit opt-in for names', () => {
  const hidden = spiritTransfer(f, exportRoster(f, view, false))!
  assert.match(hidden, /^FLW1,3349,08:03:01,27,5,4,5;/)
  assert.doesNotMatch(hidden, /Aster|Birch|TestRealm|Player-|Creature-|2026|synthetic/)
  assert.match(hidden, /;B,1,13000,1,1,2,1;H,2,2004,0;H,3,1419,1;B,2,13000,4,1,1,0;/)
  assert.match(hidden, /;B,3,16000,0,0,0,1;B,4,17600,5,0,1,0;H,5,2345,0;END$/)
  const labels = spiritTransfer(f, exportRoster(f, view, true))!
  assert.ok(labels.includes(';P,Birch-Oak;P,Aster-Oak;'))
  assert.doesNotMatch(labels, /TestRealm|Player-|Creature-/)
  assert.equal(spiritTransfer(f, roster(f, true)), hidden)
  const malicious = spiritTransfer(f, { ...view, name: () => '|a,b;c\n' })!
  assert.doesNotMatch(malicious, /\||\n|a,b|b;c/)
})

test('invalid metadata and oversized reports are kept out of the transfer', () => {
  for (const duration of [0, -1, 86401, 5, NaN]) assert.equal(spiritTransfer({ ...f, duration }, view), undefined)
  assert.equal(spiritTransfer({ ...f, started: '2026-01-01T28:01:01' }, view), undefined)
  const example = f.events.find((e) => e.spellId === 1269508 && e.amount)!
  const events = Array.from({ length: 129 }, (_, i) => ({ ...example, src: example.src + i }))
  assert.equal(spiritTransfer({ ...f, events }, view), undefined)
})

test('a nameless offline report keeps the same spirits, hits and targets', () => {
  const parsed = { ...parseLog(spiritLog(), 'synthetic.txt'), file: 'synthetic.txt' }
  const hidden = nameless([parsed]).fight(f)
  const data = spiritReport(hidden)!
  assert.equal(data.damage, spiritReport(f)?.damage)
  assert.equal(data.multi, 1)
  assert.equal(data.unknown, 1)
  assert.equal(data.blasts[0].history.length, 2)
  assert.doesNotMatch(spiritTransfer(hidden, roster(hidden, false))!, /Aster|Birch|TestRealm/)
})

test('attempt links are local to this encounter, difficulty and raid session', () => {
  const different = [
    { ...f, id: 'tomorrow', started: '2026-12-02T00:00:00' },
    { ...f, id: 'other', encounter: 3341, name: '月蚀女祭司' },
    { ...f, id: 'hard', difficulty: 244 },
  ]
  const tonight = (all: Fight[]) => attemptsTonight(f, all, new Map())
  assert.deepEqual(tonight([...different, ...fights].reverse()).map((a) => a.fight), fights)
  assert.deepEqual(tonight([...different, f]).map((a) => a.fight), [f])
  // The numbers are those of the daily summary: a pull that was reset at once has none.
  const reset = { ...f, id: 'reset', started: fights[0].started, duration: 2, events: [] }
  assert.deepEqual(
    tonight([reset, ...different.slice(0, 2), ...fights]).map((a) => [a.number, a.fight]),
    fights.map((x, i) => [i + 1, x]),
  )
})
