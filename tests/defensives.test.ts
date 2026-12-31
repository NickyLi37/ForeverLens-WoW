import test from 'node:test'
import assert from 'node:assert/strict'
import { roster } from '../src/analysis.ts'
import { hardest, protects, rescue, tanked, unaided } from '../src/defensives.ts'
import { sonyaReport } from '../src/sonya.ts'
import type { Actor, EventKind, Fight, LogEvent } from '../src/model.ts'
import supplies from '../src/consumables.json' with { type: 'json' }

const boss = 'Creature-0-0-0-0-91000-00000000AA'
const [druid, priest, paladin] = ['Player-1', 'Player-2', 'Player-3']
const actor = (id: string, kind: Actor['kind'], spec?: number): Actor => ({
  id,
  name: id,
  kind,
  spec,
  samples: [],
})
const fight = (events: LogEvent[], over: Partial<Fight> = {}): Fight => ({
  id: 'x',
  file: 'x.txt',
  zone: '',
  encounter: 0,
  name: 'Boss',
  started: '2026-01-01T00:00:00.000',
  duration: 100,
  difficulty: 0,
  size: 10,
  result: 'wipe',
  actors: [
    actor(boss, 'boss'),
    actor(druid, 'player', 1484),
    actor(priest, 'player', 1487),
    actor(paladin, 'player', 1486),
  ],
  events: events.sort((a, b) => a.t - b.t),
  advanced: true,
  ...over,
})
const line = (
  t: number,
  kind: EventKind,
  spellId: number,
  spell: string,
  src = druid,
  dst = druid,
  more: Partial<LogEvent> = {},
): LogEvent => ({ t, kind, src, dst, spell, spellId, ...more })
const hit = (t: number, amount: number, dst = druid, more: Partial<LogEvent> = {}) =>
  line(t, 'damage', 6603, '近战攻击', boss, dst, { amount, taken: dst, ...more })
const died = (t: number, dst = druid): LogEvent => ({ t, kind: 'death', src: '', dst, spell: '' })
const bark = (t: number, end: number) => [
  line(t, 'cast', 22812, '树皮术', druid, ''),
  line(t, 'buff', 22812, '树皮术', druid, druid, { aura: 'buff' }),
  line(end, 'remove', 22812, '树皮术', druid, druid, { aura: 'buff' }),
]
const short = (f: Fight, death: LogEvent) => {
  const { used, active, uses } = rescue(f, death)
  return {
    used: used.map((u) => [u.name, Number(u.before.toFixed(3))]),
    active: active.map((s) => [s.name, s.left && Number(s.left.toFixed(3))]),
    uses: uses.map((u) => [u.name, u.count]),
  }
}

test('自救只看阵亡前十秒里自己用过的，身上还有的写剩余时间，本场次数算到阵亡为止', () => {
  const death = died(60.02)
  const f = fight([
    ...bark(5, 20),
    // The log takes the effect off with the last hit, a moment before the death.
    ...bark(48, 60),
    line(52, 'cast', 11732, '特效治疗石', druid, ''),
    line(52, 'heal', 11732, '特效治疗石', druid, druid, { amount: 1200, heal: druid }),
    hit(60, 900),
    death,
    ...bark(90, 99),
  ])
  assert.deepEqual(short(f, death), {
    used: [['特效治疗石', 8.02]],
    active: [['树皮术', 3]],
    uses: [
      ['树皮术', 2],
      ['特效治疗石', 1],
    ],
  })
  assert.equal(unaided(rescue(f, death), druid), false)
})

test('没有用过、身上也没有时三项都空，战复前用的不算到下一次阵亡', () => {
  const [first, second] = [died(20), died(26)]
  const f = fight([
    line(15, 'cast', 17534, '特效治疗药水', druid, ''),
    hit(20, 900),
    first,
    line(22, 'resurrect', 20484, '复生', priest),
    hit(26, 900),
    second,
    hit(50, 900, priest),
    died(50, priest),
  ])
  assert.deepEqual(short(f, first).used, [['特效治疗药水', 5]])
  assert.deepEqual(short(f, second), {
    used: [],
    active: [],
    uses: [['特效治疗药水', 1]],
  })
  assert.ok(unaided(rescue(f, second), druid))
  assert.deepEqual(short(f, f.events.at(-1)!), { used: [], active: [], uses: [] })
})

test('包里能挡、能免疫、能直接回血的都算自救，喝了睡觉的不算', () => {
  const drunk = (id: number) => {
    const f = fight([
      line(52, 'cast', id, '无敌', druid, ''),
      line(52, 'buff', id, '无敌', druid, druid, { aura: 'buff' }),
      hit(55, 900),
      died(55),
    ])
    const found = rescue(f, f.events.at(-1)!)
    assert.equal(unaided(found, druid), !found.used.length, String(id))
    return found
  }
  // Limited Invulnerability stops blades and no spell, so a member can die under it.
  const { used, active } = drunk(3169)
  assert.deepEqual(used.map((u) => [u.name, u.before]), [['有限无敌药水', 3]])
  assert.deepEqual(active.map((s) => [s.name, s.left]), [['有限无敌药水', 3]])
  // Light of Elune, Petrification, the Deflectors, Juju Escape, Lily Root, tea, tonic, the belt
  for (const id of [6724, 17624, 4057, 4077, 16321, 18832, 19199, 1295688, 9163])
    assert.equal(drunk(id).used.length, 1, String(id))
  // Whatever the catalogue files as healing or protection counts. Dreamless Sleep is taken for mana.
  for (const [key, [kind]] of Object.entries(supplies))
    if (['health', 'both', 'stone', 'defense'].includes(kind))
      assert.equal(drunk(Number(key)).used.length, [15822, 24360].includes(Number(key)) ? 0 : 1, key)
})

test('盾被打穿就不算还在身上，挡不住这一下的盾仍然在，别人给的不算自救', () => {
  const death = died(40.03)
  const on = (id: number, spell: string, src: string, end: number) => [
    line(30, 'cast', id, spell, src),
    line(30, 'buff', id, spell, src, druid, { aura: 'buff' }),
    line(end, 'remove', id, spell, src, druid, { aura: 'buff' }),
  ]
  const f = fight([
    ...on(10901, '真言术：盾', priest, 40),
    line(40, 'absorb', 10901, '真言术：盾', priest, druid, { amount: 300 }),
    ...on(10278, '保护祝福', paladin, 39.99),
    hit(40, 900),
    death,
  ])
  const result = rescue(f, death)
  assert.deepEqual(result.active.map((s) => [s.name, s.src]), [['保护祝福', paladin]])
  assert.ok(unaided(result, druid))
})

test('刷新后重新计时，起点不在日志里或被天赋延长时不写剩余时间', () => {
  const death = died(40)
  const aura = { aura: 'buff' as const }
  const f = fight([
    line(28, 'buff', 22812, '树皮术', druid, druid, aura),
    line(36, 'buff', 22812, '树皮术', druid, druid, { ...aura, extra: '刷新' }),
    line(10, 'buff', 22842, '狂暴回复', druid, druid, aura),
    // Only its end is in the log.
    line(40, 'remove', 20594, '石像形态', druid, druid, aura),
    hit(40, 900),
    death,
  ])
  assert.deepEqual(short(f, death).active, [
    ['树皮术', 11],
    ['石像形态', undefined],
    ['狂暴回复', undefined],
  ])
})

test('坦克最难的三段各五秒，互不重叠，写出当时开着的减伤和秒数', () => {
  const f = fight([
    ...bark(10, 25),
    ...bark(50, 52),
    ...[11, 12, 13].map((t) => hit(t, 1000)),
    ...[50, 53].map((t) => hit(t, 700)),
    hit(70, 600),
    hit(80, 100),
    ...[1, 2, 3, 4].map((t) => hit(t, 50, priest)),
    ...Array.from({ length: 96 }, (_, i) => hit(i + 1, 1, paladin)),
  ])
  const r = roster(f, true)
  const rows = hardest(f, r, druid, [0, 100])
  assert.deepEqual(
    rows.map((s) => [s.from, s.to, s.total, s.cover.map((c) => [c.name, c.seconds])]),
    [
      [11, 16, 3000, [['树皮术', 5]]],
      [50, 55, 1400, [['树皮术', 2]]],
      [70, 75, 600, []],
    ],
  )
  // A chosen phase looks only inside it.
  assert.deepEqual(hardest(f, r, druid, [60, 100]).map((s) => s.from), [70, 80])
  // More than a tenth of the melee swings makes a tank.
  const swings = f.events.filter((e) => e.taken).length
  assert.equal(swings, 107)
  assert.deepEqual([druid, priest, paladin].map((id) => tanked(f, r, id)), [false, false, true])
})

test('紧挨着更难一段的五秒也算全，选了阶段就停在阶段的末尾', () => {
  const f = fight([
    ...[20, 21, 22, 24.5].map((t) => hit(t, 1000)),
    // Over before the hardest five seconds begin, although its last hits are close to them.
    ...[14.5, 16, 17, 18].map((t) => hit(t, 500)),
    ...[60, 61, 62, 64.5].map((t) => hit(t, 800)),
    // Five seconds from the first of these reach into the stretch above. The five before it do not.
    ...[57, 58, 59].map((t) => hit(t, 300)),
  ])
  const r = roster(f, true)
  const rows = (from: number, to: number) =>
    hardest(f, r, druid, [from, to], 4).map((s) => [s.from, s.to, s.total])
  assert.deepEqual(rows(0, 100), [
    [20, 25, 4000],
    [60, 65, 3200],
    [14.5, 19.5, 2000],
    [55, 60, 900],
  ])
  assert.deepEqual(rows(0, 61.5), [
    [20, 25, 4000],
    [57, 61.5, 2500],
    [14.5, 19.5, 2000],
  ])
  assert.deepEqual(rows(16, 30), [[20, 25, 4000]])
})

test('九个职业只有一张减伤表，索尼娅页也用它', () => {
  // One for each class that has one. 12975 casts an effect with a number of its own.
  for (const id of [871, 12976, 1020, 19263, 5277, 10901, 13033, 11740, 22812, 17548, 1287842])
    assert.ok(protects(id), String(id))
  // A longer healing bonus, an attack that adds dodge, and what only lowers threat.
  for (const id of [1328548, 14278, 10942, 12975, undefined]) assert.ok(!protects(id), String(id))
  const sonya = 'Creature-0-0-0-0-259912-00000000AA'
  const death = died(60)
  const f = fight(
    [
      line(50, 'cast', 1295565, '复仇化身', sonya, sonya),
      ...[21, 22, 23, 24, 60].map((t) => hit(t, 900, druid, { src: sonya })),
      line(55, 'buff', 5277, '闪避', druid, druid, { aura: 'buff' }),
      death,
    ],
    { encounter: 3490 },
  )
  f.actors[0].id = sonya
  assert.deepEqual(
    sonyaReport(f)!.phase!.recaps[0].defensives.map((e) => e.spell),
    ['闪避'],
  )
})
