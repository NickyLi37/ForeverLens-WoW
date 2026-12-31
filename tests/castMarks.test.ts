import assert from 'node:assert/strict'
import test from 'node:test'
import { exampleBattle } from '../demo.mjs'
import {
  around,
  besideHit,
  drawLane,
  fit,
  foeLanes,
  gridLines,
  healthPath,
  heightOf,
  hitBars,
  isPicked,
  markOf,
  memberLanes,
  openLanes,
  spellName,
  type Look,
  type Mark,
  type View,
} from '../src/castMarks.ts'
import { castTimeline, fightCasts, type CastSpan, type CastStatus } from '../src/castTimeline.ts'
import type { Fight, LogEvent } from '../src/model.ts'
import { parseLog } from '../src/parser.ts'

let ids = 0
const cast = (start: number, end = start, status: CastStatus = end > start ? 'cast' : 'instant', spell = '快速治疗'): CastSpan => ({
  id: ++ids, src: 'a', dst: 'b', spell, start, end, status, effects: [],
})
const mark = (start: number, end = start, look: Look = 'cast', icon?: string): Mark => markOf(cast(start, end), look, icon)
/** Left and right edge of every bar in a path. A rounded corner lies outside the straight line. */
const bars = (d = '') =>
  [...d.matchAll(/M(-?[\d.]+) [\d.]+h([\d.]+)(?:v|a([\d.]+))/g)].map(([, x, w, r = 0]) => [
    +x - +r,
    +x + +w + +r,
  ])
const pathOf = (lane: ReturnType<typeof drawLane>, look: string) => new Map(lane.paths).get(look)
const wide: View = { from: 0, to: 600, width: 934 }

test('所选时段取整秒，至少五秒，留在战斗之内', () => {
  assert.deepEqual(fit(12.4, 41.7, 96.4), [12, 41])
  assert.deepEqual(fit(50, 51, 96.4), [50, 55])
  assert.deepEqual(fit(-8, 22, 96.4), [0, 30])
  // The last second of a fight is seldom a whole one, and the end belongs to the part.
  assert.deepEqual(fit(80, 110, 96.4), [66, 96.4])
  assert.deepEqual(fit(0, 500, 96.4), [0, 96.4])
  assert.deepEqual(around(35.7, 96.4), [20, 50])
  assert.deepEqual(around(95, 96.4), [66, 96.4])
  assert.deepEqual(around(20, 38.2), [0, 38.2])
})

test('时间刻度至少相隔八十像素，末尾的刻度不压住结束时间', () => {
  assert.deepEqual(gridLines({ from: 20, to: 50, width: 934 }), [25, 30, 35, 40, 45])
  // Eighteen seconds are no multiple of five.
  assert.deepEqual(gridLines({ from: 176, to: 194, width: 498 }), [179, 182, 185, 188, 191])
  assert.deepEqual(gridLines(wide), [60, 120, 180, 240, 300, 360, 420, 480, 540])
  for (const v of [wide, { from: 0, to: 96, width: 686 }, { from: 7, to: 12, width: 300 }]) {
    const at = [v.from, ...gridLines(v), v.to].map((t) => ((t - v.from) * v.width) / (v.to - v.from))
    assert.ok(at.slice(1, -1).every((x, i) => x - at[i] >= 80), JSON.stringify(v))
  }
})

test('十分钟的战斗里每次施法仍是单独一条，不连成一片', () => {
  const marks = Array.from({ length: 390 }, (_, i) => mark(i * 1.52, i * 1.52 + (i % 3 ? 0 : 1.4)))
  const lane = drawLane(marks, wide)
  const lines = bars(pathOf(lane, 'cast'))
  assert.ok(lines.length > 380, lines.length + ' of 390')
  for (let i = 1; i < lines.length; i++)
    assert.ok(lines[i][0] - lines[i - 1][1] >= 1, 'No gap before ' + lines[i][0])
  // A bar of two pixels says nothing about its length.
  assert.equal(pathOf(lane, 'cast is-trail'), undefined)
  // Two on one pixel are one line, and never one that stands somewhere else.
  assert.equal(drawLane([mark(10), mark(10.01), mark(10.02)], wide).drawn.length, 2)
})

test('读条画出时长，越过边缘的部分截掉，边缘上的标记仍在轨道之内', () => {
  const v = { from: 0, to: 30, width: 900 }
  const lane = drawLane([mark(2, 5), mark(28, 33), mark(30.5, 32, 'bar')], v)
  assert.deepEqual(bars(pathOf(lane, 'cast is-trail')), [[60, 150], [840, 900]])
  // The second one lands outside, so nothing says that it landed here.
  assert.deepEqual(bars(pathOf(lane, 'cast')), [[149, 152]])
  assert.equal(pathOf(lane, 'bar'), undefined)
  const edges = drawLane([mark(0), mark(30), mark(30, 34, 'kick')], v)
  assert.deepEqual(bars(pathOf(edges, 'cast')), [[0, 3], [897, 900]])
  const late = drawLane([mark(29.99, 34, 'kick')], v)
  assert.deepEqual(bars(pathOf(late, 'kick')), [[897, 900]])
  // Rounded corners take nothing from the length of a bar.
  assert.deepEqual(bars(pathOf(drawLane([mark(10, 12, 'bar')], v), 'bar')), [[300, 359]])
  // A channel takes effect at once and goes on.
  const channel = drawLane([markOf(cast(10, 14, 'channel'), 'cast')], v)
  assert.deepEqual(bars(pathOf(channel, 'cast')), [[299, 302]])
  assert.deepEqual(bars(pathOf(channel, 'cast is-trail')), [[300, 420]])
})

test('目标职业的图标要么都有位置，要么都不画', () => {
  const v = { from: 0, to: 30, width: 900 }
  const every = (step: number) =>
    drawLane(Array.from({ length: 10 }, (_, i) => mark(2 + i * step, undefined, 'cast', 'mage.png')), v)
  const free = every(2)
  assert.equal(free.icons.length, 10)
  assert.ok(free.icons.every(({ x }, i) => x >= free.drawn[i].right + 3))
  assert.deepEqual(every(0.5).icons, [])
  // A long bar has room inside.
  const { icons, drawn } = drawLane([mark(2, 4.5, 'cast', 'mage.png'), mark(4.5, 7, 'cast', 'mage.png')], v)
  assert.ok(icons.every(({ x }, i) => x > drawn[i].left && x + 14 < drawn[i].right))
})

test('药水的使用与回蓝合成一个标记，自动射击单独排在最后', () => {
  const potion = cast(20, 20, 'instant', '特效法力药水')
  const gain = { ...cast(20.001, 20.001, 'mana', '特效法力药水'), amount: 1670 }
  const shots = [1, 3, 5, 7].map((t) => cast(t, t, 'auto', '自动射击'))
  const heals = [cast(2, 3.5), cast(9, 10.5), cast(12, 12.8, 'failed'), cast(14, 15, 'interrupted')]
  const wasted = { ...cast(16, 17.5), mends: true as const, amount: 0, excess: 900 }
  const lanes = memberLanes([...shots, ...heals, wasted, potion, gain])
  assert.deepEqual(lanes.map((l) => [l.key, l.tone, l.spans.length, l.marks.length]), [
    ['快速治疗', 'main', 5, 5],
    ['特效法力药水', undefined, 2, 1],
    ['自动射击', 'quiet', 4, 4],
  ])
  assert.deepEqual(lanes[0].marks.map((m) => m.look), ['cast', 'cast', 'lost', 'kick', 'over'])
  const [both] = lanes[1].marks
  assert.deepEqual([both.look, isPicked(both, potion.id), isPicked(both, gain.id), isPicked(both, 0)], ['mana', true, true, false])
})

test('时段内的次数按生效时刻计，只露出一截读条的技能仍有一行', () => {
  const lanes = memberLanes([cast(2, 4), cast(19, 21), cast(8, 26, 'channel', '宁静'), cast(40, 42, undefined, '治疗之触')])
  assert.deepEqual(
    openLanes(lanes, { from: 10, to: 20, width: 900 }).map(({ lane, count }) => [lane.key, count]),
    [['快速治疗', 0], ['宁静', 0]],
  )
  assert.deepEqual(
    openLanes(lanes, { from: 0, to: 30, width: 900 }).map(({ lane, count }) => [lane.key, count]),
    [['快速治疗', 2], ['宁静', 1]],
  )
})

test('首领技能：图鉴里的排在前面，不停使用的排在最后，致死的一次单独标出', () => {
  const f = parseLog(exampleBattle(), 'demo.txt').fights[17]
  const boss = f.actors.find((a) => a.kind === 'boss')!
  const lanes = foeLanes(f, castTimeline(f, boss.id, fightCasts(f)).spans)
  assert.deepEqual(lanes.map((l) => [spellName(l.first), l.tone, [...new Set(l.marks.map((m) => m.look))]]), [
    ['无情推进', 'main', ['spell', 'fatal']],
    ['演示·回响', undefined, ['kick', 'bar']],
    ['演示·裂地', 'quiet', ['filler']],
  ])
})

test('首领的普通射击有卡片也排在最后，每隔几秒一次的图鉴技能仍在前面', () => {
  const f = { encounter: 3340, duration: 120, actors: [], events: [] } as unknown as Fight
  const uses = (spell: string, spellId: number, gap: number) =>
    Array.from({ length: Math.floor(120 / gap) }, (_, i) => ({ ...cast(i * gap), spell, spellId }))
  const lanes = foeLanes(f, [...uses('射击', 1272941, 2), ...uses('箭雨', 1272606, 4), ...uses('演示·挥砍', 1, 3)])
  assert.deepEqual(lanes.map((l) => [l.first.spell, l.tone]), [
    ['箭雨', 'main'],
    ['射击', 'quiet'],
    ['演示·挥砍', 'quiet'],
  ])
})

test('血量按读数成阶梯，阵亡落到零，复活后另起一段', () => {
  const v = { from: 0, to: 10, width: 100 }
  const y = (pct: number) => heightOf(pct).toFixed(1)
  const health = [{ t: 1, pct: 100 }, { t: 3, pct: 40 }, { t: 6.5, pct: 100 }, { t: 8, pct: 50 }]
  assert.equal(
    healthPath({ health, dead: [[5, 7]] }, v),
    `M10.0 ${y(100)}H30.0V${y(40)}H50.0V${y(0)}M80.0 ${y(50)}H100`,
  )
  // Entered in the middle, the line starts at the edge with what was read last.
  assert.equal(healthPath({ health, dead: [] }, { ...v, from: 4, to: 6 }), `M0 ${y(40)}H100`)
  assert.equal(healthPath({ health: [], dead: [] }, v), '')
})

test('挤在一起的承伤取最重的一次，文字放在不盖住其他承伤的一侧', () => {
  const hit = (t: number, amount: number) => ({ t, amount, kind: 'damage', src: 'x', dst: 'a', spell: '顺劈' }) as LogEvent
  const v = { from: 0, to: 30, width: 600 }
  const hits = [hit(2, 100), hit(10, 400), hit(10.01, 1000), hit(12, 50), hit(40, 9000)]
  const { bars, size, hardest } = hitBars(hits, v)
  assert.equal(size, 4)
  assert.equal(hardest, hits[2])
  // The highest fills the lane, and even the smallest can be seen.
  assert.deepEqual(bars.map(([, height]) => height), [3, 18, 3])
  assert.equal(besideHit(hits[2], 80, bars, v), 'left')
  assert.equal(besideHit(hits[2], 180, bars, v), undefined)
  assert.equal(besideHit(hits[0], 80, bars, v), 'right')
})
