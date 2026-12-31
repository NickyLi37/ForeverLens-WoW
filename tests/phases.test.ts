import test from 'node:test'
import assert from 'node:assert/strict'
import { guideFor, type Phase, type PhaseTrigger } from '../src/guidebook.ts'
import type { Actor, EventKind, Fight, LogEvent } from '../src/model.ts'
import { fightPhases, phaseRanges, phaseSpans, type PhaseSpan } from '../src/phases.ts'

const fight = (over: Partial<Fight>): Fight => ({
  id: 'x',
  file: 'x.txt',
  zone: '',
  encounter: 0,
  name: 'Boss',
  started: '2026-01-01T00:00:00.000',
  duration: 100,
  difficulty: 0,
  size: 10,
  result: 'kill',
  actors: [],
  events: [],
  advanced: true,
  ...over,
})
/** Health as [seconds, percent] pairs. The sixth GUID field is the NPC ID. */
const unit = (health: [number, number][], npc = 100, kind: Actor['kind'] = 'boss'): Actor => ({
  id: 'Creature-0-1-2-3-' + npc + '-00000000AA',
  name: 'Unit ' + npc,
  kind,
  samples: health.map(([t, percent]) => ({
    t,
    x: 0,
    y: 0,
    hp: Math.round(percent * 10000),
    max: 1000000,
    facing: 0,
  })),
})
const cast = (t: number, spellId: number, kind: EventKind = 'cast'): LogEvent => ({
  t,
  kind,
  src: 'b',
  dst: 'p',
  spell: 'Spell',
  spellId,
})
const phase = (when?: PhaseTrigger): Phase => ({
  name: ['阶段', 'Phase'],
  text: ['说明', 'Text'],
  when,
})
const shape = (spans: PhaseSpan[]) => spans.map((s) => [s.index, s.start, s.end])

test('生命阈值阶段单向推进，团灭只画到打到的阶段，攻略估算的边界带标记', () => {
  const phases = [phase(), phase({ hp: 65, approx: true }), phase({ hp: 40 })]
  const health: [number, number][] = [
    [0, 100],
    [10, 80],
    [20, 65],
    [30, 50],
    [40, 39.96],
    [50, 10],
  ]
  const kill = phaseSpans(fight({ duration: 60, actors: [unit(health)] }), phases)
  assert.deepEqual(shape(kill), [
    [0, 0, 20],
    [1, 20, 40],
    [2, 40, 60],
  ])
  assert.deepEqual(
    kill.map((s) => s.approx),
    [false, true, false],
  )
  const wipe = phaseSpans(
    fight({ duration: 35, result: 'wipe', actors: [unit(health.slice(0, 4))] }),
    phases,
  )
  assert.deepEqual(shape(wipe), [
    [0, 0, 20],
    [1, 20, 35],
  ])
  // Never left the first phase: the band still says so.
  assert.deepEqual(shape(phaseSpans(fight({ actors: [unit([[0, 100]])] }), phases)), [[0, 0, 100]])
  // A recording that starts with the boss already low is in that phase from its first second.
  const late = unit([
    [0, 30],
    [20, 5],
  ])
  assert.deepEqual(shape(phaseSpans(fight({ result: 'partial', actors: [late] }), phases)), [
    [2, 0, 100],
  ])
})

test('施法触发的循环阶段按顺序解锁，同一阶段的重复施法不重开', () => {
  const [a, b, c] = [11, 22, 33]
  const phases = [phase({ cast: a }), phase({ cast: [b, 23] }), phase({ cast: c })]
  const events = [
    cast(5, a), // already in the first phase
    cast(8, c), // the second phase has not happened yet
    cast(20, b, 'start'),
    cast(22, b), // the same cast finishing
    cast(30, c, 'debuff'),
    cast(31, c, 'damage'), // damage is not a beginning
    cast(40, a, 'buff'),
    cast(55, 23),
    { ...cast(60, c, 'debuff'), stackDown: true },
    cast(70, c, 'remove'),
  ]
  assert.deepEqual(shape(phaseSpans(fight({ events }), phases)), [
    [0, 0, 20],
    [1, 20, 30],
    [2, 30, 40],
    [0, 40, 55],
    [1, 55, 100],
  ])
})

test('限时阶段结束后回到被它盖住的阶段，期间的血量变化在结束时才显示', () => {
  const phases = [phase(), phase({ cast: 7, for: 10 }), phase({ hp: 50 })]
  const events = [cast(20, 7, 'start'), cast(23, 7), cast(60, 7, 'start'), cast(64, 7)]
  const during = unit([
    [0, 100],
    [21.5, 50],
    [90, 20],
  ])
  assert.deepEqual(shape(phaseSpans(fight({ events, actors: [during] }), phases)), [
    [0, 0, 20],
    [1, 20, 30],
    [2, 30, 60],
    [1, 60, 70],
    [2, 70, 100],
  ])
  // Health crosses a second before the cast: no one-second stripe of the new phase.
  const before = unit([
    [0, 100],
    [19, 50],
  ])
  assert.deepEqual(shape(phaseSpans(fight({ events, actors: [before] }), phases)).slice(0, 3), [
    [0, 0, 20],
    [1, 20, 30],
    [2, 30, 60],
  ])
  // Well before it: the new phase shows on its own first.
  const early = unit([
    [0, 100],
    [12, 50],
  ])
  assert.deepEqual(shape(phaseSpans(fight({ events, actors: [early] }), phases)).slice(0, 3), [
    [0, 0, 12],
    [2, 12, 20],
    [1, 20, 30],
  ])
  // A window still open at the end of the pull simply runs out with it.
  assert.deepEqual(
    shape(phaseSpans(fight({ duration: 25, events, actors: [unit([[0, 100]])] }), phases)),
    [
      [0, 0, 20],
      [1, 20, 25],
    ],
  )
})

test('最终阶段开始后不再被限时阶段或循环施法打断', () => {
  const phases = [phase(), phase({ cast: 7, for: 10 }), phase({ hp: 10, final: true })]
  const events = [cast(20, 7), cast(52, 7), cast(80, 7)]
  const boss = unit([
    [0, 40],
    [50, 10],
  ])
  assert.deepEqual(shape(phaseSpans(fight({ events, actors: [boss] }), phases)), [
    [0, 0, 20],
    [1, 20, 30],
    [0, 30, 50],
    [2, 50, 100],
  ])
  // Reaching it inside a window ends the window at once.
  const inside = unit([
    [0, 40],
    [25, 10],
  ])
  assert.deepEqual(shape(phaseSpans(fight({ events, actors: [inside] }), phases)), [
    [0, 0, 20],
    [1, 20, 25],
    [2, 25, 100],
  ])
})

test('首领倒地停在 1 点生命也算归零，回满后再次倒地重新触发', () => {
  const phases = [phase({ cast: 9 }), phase({ hp: 0 })]
  const boss = unit([
    [0, 100],
    [28, 2],
    [30, 0.0001],
    [45, 0.0002],
    [61, 100],
    [88, 0.9],
    [90, 0.0001],
  ])
  const events = [cast(60, 9, 'buff')]
  assert.deepEqual(shape(phaseSpans(fight({ events, actors: [boss] }), phases)), [
    [0, 0, 30],
    [1, 30, 60],
    [0, 60, 90],
    [1, 90, 100],
  ])
})

test('单位出场与指定单位的血量可以触发阶段，光环移除不算出场', () => {
  const phases = [phase(), phase({ unit: 200 }), phase({ hp: 50, unit: 200 })]
  const first = unit([
    [0, 100],
    [80, 30],
  ])
  const second = unit(
    [
      [40, 100],
      [70, 50],
    ],
    200,
    'enemy',
  )
  const events = [
    { ...cast(1, 5, 'remove'), dst: second.id },
    { ...cast(39, 5, 'debuff'), src: 'p', dst: second.id },
  ]
  assert.deepEqual(shape(phaseSpans(fight({ events, actors: [first, second] }), phases)), [
    [0, 0, 39],
    [1, 39, 70],
    [2, 70, 100],
  ])
  // The first boss falling to half does not count for a threshold that names another unit.
  assert.deepEqual(shape(phaseSpans(fight({ actors: [first] }), phases)), [[0, 0, 100]])
})

test('按时间轮换的阶段照列表或固定间隔切换，超出战斗时长的时间点忽略', () => {
  const listed = [
    phase({ time: [90, 180, 270], approx: true }),
    phase({ time: [45, 135, 225], approx: true }),
    phase(),
  ]
  const turns = [
    [0, 0, 45],
    [1, 45, 90],
    [0, 90, 135],
    [1, 135, 180],
    [0, 180, 200],
  ]
  const spans = phaseSpans(fight({ duration: 200 }), listed)
  assert.deepEqual(shape(spans), turns)
  assert.deepEqual(
    spans.map((s) => s.approx),
    [false, true, true, true, true],
  )
  // The same alternation written as "every 90 seconds" keeps going however long the pull is.
  const repeating = [phase({ time: 90, every: 90 }), phase({ time: 45, every: 90 })]
  assert.deepEqual(shape(phaseSpans(fight({ duration: 200 }), repeating)), turns)
  assert.equal(phaseSpans(fight({ duration: 900 }), repeating).length, 20)
  assert.equal(phaseSpans(fight({ duration: 900 }), listed).length, 7)
  // An interval that makes no sense means no repeat, not a loop that never ends.
  const broken = [phase(), phase({ time: 45, every: -90 })]
  assert.deepEqual(shape(phaseSpans(fight({ duration: 200 }), broken)), [
    [0, 0, 45],
    [1, 45, 200],
  ])
})

test('没有触发条件、缺少敌方血量或小怪战斗时不生成阶段，过短的片段并入前一段', () => {
  assert.deepEqual(phaseSpans(fight({}), [phase(), phase()]), [])
  assert.deepEqual(phaseSpans(fight({}), undefined), [])
  const byHealth = [phase(), phase({ hp: 50 })]
  // No enemy health in the log: where the phase changed cannot be known.
  assert.deepEqual(phaseSpans(fight({ advanced: false }), byHealth), [])
  assert.deepEqual(phaseSpans(fight({ actors: [unit([])] }), byHealth), [])
  // Health of an add says nothing about the boss either.
  const add = unit(
    [
      [0, 100],
      [30, 40],
    ],
    300,
    'enemy',
  )
  assert.deepEqual(phaseSpans(fight({ actors: [add] }), byHealth), [])
  assert.deepEqual(
    shape(phaseSpans(fight({ actors: [add] }), [phase(), phase({ hp: 50, unit: 300 })])),
    [
      [0, 0, 30],
      [1, 30, 100],
    ],
  )
  assert.deepEqual(phaseSpans(fight({ result: 'pack', actors: [unit([[0, 40]])] }), byHealth), [])
  assert.deepEqual(phaseSpans(fight({ duration: 0 }), [phase(), phase({ time: 5 })]), [])
  // A cast bar that starts as the boss dies is not a phase.
  const byCast = [phase({ cast: 1 }), phase({ cast: 2 })]
  assert.deepEqual(shape(phaseSpans(fight({ events: [cast(30, 2), cast(99.6, 1)] }), byCast)), [
    [0, 0, 30],
    [1, 30, 100],
  ])
  assert.equal(fightPhases(fight({ encounter: 987654321 })), undefined)
})

test('攻略里的触发编号能在一场战斗里还原出循环', () => {
  const id = 3491
  const phases = guideFor(id)!.phases!
  const first = (i: number) => [phases[i].when!.cast!].flat()[0]
  const events = [
    cast(9, first(0), 'start'),
    cast(45, first(1), 'buff'),
    cast(55, first(2), 'start'),
    cast(58, first(0), 'start'),
    cast(96, first(1), 'buff'),
  ]
  const got = fightPhases(fight({ encounter: id, name: '寒嚎', duration: 100, events }))!
  assert.equal(got.phases, phases)
  assert.deepEqual(shape(got.spans), [
    [0, 0, 45],
    [1, 45, 55],
    [2, 55, 58],
    [0, 58, 96],
    [1, 96, 100],
  ])
})

test('阶段按钮按先后排，反复出现的编号，首尾不重叠', () => {
  const [, dark, , avatar] = guideFor(3490)!.phases!
  const [night, end] = [dark, avatar].map((p) => [p.when!.cast!].flat()[0])
  const shadow = unit([
    [0, 100],
    [40, 74],
    [90, 49],
  ])
  const ranges = phaseRanges(
    fight({
      encounter: 3490,
      name: '索尼娅·暗影之谷',
      duration: 180,
      actors: [shadow],
      events: [cast(41.5, night), cast(91.5, night), cast(150, end)],
    }),
  )
  assert.deepEqual(
    ranges.map((p) => [p.name[0], p.from, p.to]),
    [
      ['开场到 75%', 0, 41.499],
      ['天黑 1', 41.5, 66.499],
      ['75% 以后 1', 66.5, 91.499],
      ['天黑 2', 91.5, 116.499],
      ['75% 以后 2', 116.5, 149.999],
      ['复仇化身', 150, 180],
    ],
  )
  assert.deepEqual([ranges[1].name[1], ranges[3].name[1]], ['Darkness 1', 'Darkness 2'])
  // One phase only is the whole fight: no button for that.
  assert.deepEqual(phaseRanges(fight({ encounter: 3490, actors: [shadow], duration: 30 })), [])
  assert.deepEqual(phaseRanges(fight({ encounter: 987654321 })), [])
})
