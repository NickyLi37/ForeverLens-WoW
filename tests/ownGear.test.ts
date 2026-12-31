// The crown on the loot page: whose gear list it is, and which drops it stands on.
import test from 'node:test'
import assert from 'node:assert/strict'
import { best, wantedBy } from '../src/best.ts'
import trees from '../src/gear/talents.json' with { type: 'json' }
import { ownList } from '../src/ownGear.ts'
import { lootData } from '../src/lootData.ts'
import type { Fight } from '../src/model.ts'

const me = 'Player-1-A'
/** All points of one tree, as the start of a boss fight writes them. */
const learned = (spec: number, tab: number) =>
  (trees as unknown as Record<number, { nodes: number[][] }>)[spec].nodes
    .filter((n) => n[1] === tab)
    .map((n) => ({ node: n[0], rank: n[4] }))
const fight = (id: string, started: string, spec?: number, tab = 0, more: object = {}) =>
  ({
    id,
    started,
    result: spec ? 'wipe' : 'pack',
    recorder: me,
    actors: [
      { id: me, name: 'Amber', kind: 'player', ...(spec && { spec, talents: learned(spec, tab) }) },
      { id: 'Creature-1', name: 'Guard', kind: 'enemy' },
    ],
    events: [],
    ...more,
  }) as unknown as Fight

test('毕业清单取自记录者自己的天赋，小怪场次用同一人最近一场首领战', () => {
  const early = fight('a', '2026-12-30T20:00:00.000', 1491, 2)
  const late = fight('b', '2026-12-30T21:00:00.000', 1491, 1)
  const trash = fight('c', '2026-12-30T20:30:00.000')
  const all = [early, trash, late]
  assert.equal(ownList(all, early)?.id, 'warrior/protection')
  assert.equal(ownList(all, trash)?.id, 'warrior/fury')
  assert.equal(ownList(all)?.id, 'warrior/fury')
  for (const set of best.sets.filter((s) => !s.id.startsWith('druid/feral')))
    assert.equal(ownList([fight('x', '2026-12-30T20:00:00.000', set.tree, set.tab)])?.id, set.id)
})

test('认不出记录者或没有天赋时不猜', () => {
  assert.equal(ownList([]), undefined)
  assert.equal(ownList([fight('a', '2026-12-30T20:00:00.000')]), undefined)
  const nameless = fight('a', '2026-12-30T20:00:00.000', 1491, 2, { recorder: undefined })
  assert.equal(ownList([nameless], nameless), undefined)
  const blank = fight('b', '2026-12-30T20:00:00.000', 1491, 2)
  blank.actors[0].talents = []
  assert.equal(ownList([blank], blank), undefined)
  // Another player's log that is open as well says nothing about this one.
  const other = fight('c', '2026-12-30T22:00:00.000', 1482, 0, { recorder: 'Player-1-B' })
  assert.equal(ownList([other], fight('d', '2026-12-30T21:00:00.000')), undefined)
})

test('猫和熊同一棵天赋，挨打的那个是熊', () => {
  const swings = (dst: string) => ({
    events: Array.from({ length: 20 }, (_, i) => ({ t: i, type: 'damage', src: 'Creature-1', dst, taken: dst, amount: 100, spell: 'Melee', spellId: 0 })),
  })
  assert.equal(ownList([fight('a', '2026-12-30T20:00:00.000', 1484, 1)])?.id, 'druid/feral')
  assert.equal(ownList([fight('b', '2026-12-30T20:00:00.000', 1484, 1, swings(me))])?.id, 'druid/feral-tank')
})

test('皇冠标的都是掉落页上有的物品，凭证代替换来的成品', () => {
  const dropped = new Set([
    ...Object.values(lootData.bosses).flat(),
    ...Object.values(lootData.zones).flatMap((rows) => rows.flatMap((row) => row.items)),
  ])
  for (const set of best.sets) {
    const wanted = wantedBy(set)
    for (const id of set.items) {
      const token = best.tokens[id]
      if (token) assert.ok(wanted.has(token) && dropped.has(token) && !wanted.has(id), set.id + ' ' + id)
    }
    assert.ok([...wanted].filter((id) => dropped.has(id)).length >= 6, set.id)
  }
})
