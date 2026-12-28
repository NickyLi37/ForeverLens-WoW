import test from 'node:test'
import assert from 'node:assert/strict'
import {
  available,
  bossDistance,
  clip,
  deathTimeline,
  defeated,
  exactLabel,
  flags,
  frame,
  makeBadgeLayout,
  makeCamera,
  project,
  projection,
  spawnStatus,
  spreadReading,
  tooltip,
  unitsAt,
} from '../src/scene.ts'
import {
  cardName,
  guideRanges,
  limit,
  locate,
  place,
  presets,
  ranges,
  reach,
  reachText,
  same,
  span,
  tidy,
  toggleRing,
  yards,
  yd,
  type Ring,
  type Ruler,
  type Unit,
} from '../src/measure.ts'
import { guides, type Mechanic } from '../src/guidebook.ts'
import type { Actor, Fight, Sample } from '../src/model.ts'
import { parseLog } from '../src/parser.ts'
import { raidLog } from './fixture.ts'
import { replayTotals } from '../src/scene.ts'
import { roster, summarize } from '../src/analysis.ts'
import { watchDeath } from '../src/watch.ts'
const sample = (t: number, x: number, y: number, hp = 100): Sample => ({
  t,
  x,
  y,
  hp,
  max: 100,
  facing: 0,
})
const demo = () => parseLog(raidLog(), 'demo.txt').fights[0]
const badge = (i: number, t: number, x: number, y: number, scale = 1, pan = 0) => {
  const kind = i ? 'player' : 'boss'
  const a: Actor = { id: String(i), name: '', kind, samples: [] }
  const s = sample(t, -y, -x)
  const anchor = { x: x * scale + pan, y: y * scale }
  return { ...anchor, anchor, a, s, radius: i ? 10 : 19 }
}
type Badge = ReturnType<typeof badge>
const pixels = (a: Badge, b: Badge) => Math.hypot(a.x - b.x, a.y - b.y)
const positions = (marks: Badge[]) => marks.map(({ x, y }) => [x, y])

test('站位回放：微小采样变化不会把密集职业图标重新洗牌，原始位置和首领不受影响', () => {
  for (const scale of [2, 35]) {
    const arrange = makeBadgeLayout()
    let prev: Badge[] = []
    for (let frame = 0; frame <= 60; frame++) {
      const t = frame / 30
      const marks = [badge(0, t, 0, 0, scale)]
      for (let i = 1; i <= 22; i++) {
        const angle = i * 2.4 + t * 3
        marks.push(badge(i, t, 1 + Math.sin(angle) * 0.02, Math.cos(angle) * 0.02, scale))
      }
      // The roster order can change as units appear. Track identity, not array index.
      if (frame % 2) marks.push(...marks.splice(1, 4))
      const samples = marks.map((m) => [{ ...m.s }, { ...m.anchor }])
      arrange(marks, t, scale)
      assert.deepEqual(marks.map((m) => [m.s, m.anchor]), samples)
      assert.deepEqual(positions(marks.slice(0, 1)), [[0, 0]])
      for (const m of marks) {
        const before = prev.find((p) => p.a.id === m.a.id)
        if (before) assert.ok(pixels(m, before) < 2, 'a tiny move must not swap badges')
        for (const b of marks) if (b !== m) assert.ok(pixels(m, b) >= m.radius + b.radius)
      }
      prev = marks
    }
  }
})

test('站位回放：静止叠点、同帧重绘和拖动镜头不产生漂移，过期坐标再次采到也不跳', () => {
  const arrange = makeBadgeLayout()
  const pile = (t: number, pan: number) => {
    const marks = Array.from({ length: 40 }, (_, i) => badge(i, t, 0, 0, 2, pan))
    for (const m of marks) m.s.t = t < 6 ? 0 : 6
    arrange(marks, t, 2)
    return marks
  }
  const start = pile(0, 0)
  for (const a of start)
    for (const b of start) if (a !== b) assert.ok(pixels(a, b) >= a.radius + b.radius)
  const panned = positions(start).map(([x, y]) => [x + 80, y])
  assert.deepEqual(positions(pile(0, 80)), panned)
  for (let i = 1; i <= 200; i++) assert.deepEqual(positions(pile(i / 30, 80)), panned)
})

test('站位回放：相向穿行后图标各自归位，跳转、真实站位和换镜头不会沿用旧偏移', () => {
  const arrange = makeBadgeLayout()
  let prev: Badge[] = []
  for (let i = 0; i <= 150; i++) {
    const t = i / 30
    const x = Math.min(80, i * 2 - 60)
    const marks = [badge(1, t, x, 0), badge(2, t, -x, 0)]
    arrange(marks, t, 1)
    assert.ok(pixels(marks[0], marks[1]) >= 20)
    if (prev.length) for (let n = 0; n < 2; n++) assert.ok(pixels(marks[n], prev[n]) < 9)
    prev = marks
  }
  assert.deepEqual(positions(prev), [[80, 0], [-80, 0]])
  for (const [time, scale, dots] of [[4, 2, 0], [12, 2, 0], [5.1, 8, 0], [5.1, 2, 1]]) {
    const group = [badge(1, 5, 0, 0), badge(2, 5, 0, 0)]
    arrange(group, 5, 2)
    assert.ok(pixels(group[0], group[1]) >= 20)
    if (dots) arrange([], 5, 2)
    const next = [badge(1, time, 1, 0, scale)]
    arrange(next, time, scale)
    assert.deepEqual(positions(next), [[scale, 0]])
  }
})

test('回放侧栏统计在整场、精确时间戳和反复拖动后均与原事件一致', () => {
  const f = demo(),
    calc = replayTotals(f)
  for (const [lo, hi] of [
    [0, f.duration],
    [8, 9.6],
    [5, 16.222],
    [2.001, 2.001],
    [0, 0],
    [0, 12],
  ]) {
    assert.deepEqual(calc(lo, hi), summarize(f, lo, hi))
  }
})
test('回放固定观察窗排除远处离场点，跟随与全场视野可重现', () => {
  const f = demo(),
    actor = f.actors.find((a) => a.kind === 'player')!
  actor.samples.push(sample(31, 1100, 1900))
  const camera = makeCamera(f)
  assert.ok(frame(f)!.w > 1200)
  assert.ok(camera(12)!.w < 100)
  const origin = camera(11)
  camera(28)
  assert.deepEqual(camera(11), origin)
  const s = actor.samples[1]
  assert.equal(camera(s.t, actor)!.x, -s.y)
  assert.equal(camera(s.t, actor)!.y, -s.x)
})
test('缺失采样时不生成坐标，长间隔与大位移不补线，朝向采用短弧', () => {
  const f = parseLog(raidLog(20, false), 'demo.txt').fights[0]
  assert.equal(available(f).count, 0)
  assert.equal(frame(f), null)
  assert.equal(makeCamera(f)(3), null)
  const a = sample(2, 1, 1),
    b = sample(4, 5, 9)
  a.facing = Math.PI * 2 - 0.2
  b.facing = 0.2
  const mid = project(a, b, 3)
  assert.equal(mid.x, 3)
  assert.equal(mid.y, 5)
  assert.ok(Math.abs(mid.facing - Math.PI * 2) < 0.0001)
  assert.equal(project(a, { ...b, t: 6.1 }, 3), a)
  assert.equal(project(a, { ...b, x: 55 }, 3), a)
})
test('阵亡标记在后续存活采样时解除，兼容未记录施法的自我复活和拖回', () => {
  const f = demo(),
    a = f.actors[0]
  a.samples = [sample(0, 0, 0), sample(1, 0, 0, 0), sample(4, 0, 0, 90), sample(6, 0, 0, 0)]
  f.events = [
    { src: '', dst: a.id, kind: 'death', t: 1, spell: '死亡' },
    { src: '', dst: a.id, kind: 'resurrect', t: 2, spell: '复活' },
    { src: '', dst: a.id, kind: 'death', t: 6, spell: '死亡' },
  ]
  const deaths = deathTimeline(f)
  assert.equal(defeated(deaths, a, 3), true)
  assert.equal(defeated(deaths, a, 4), false)
  assert.equal(defeated(deaths, a, 6), true)
  assert.equal(defeated(deaths, a, 0.9), false)
})
test('救赎之魂期间的满血不算复活：到日志的第二次标记为止，没有标记时最多 15.5 秒', () => {
  const f = demo(),
    a = f.actors[0]
  const downs = (death: { loggedAt?: number }, cast?: number) => {
    f.events = [
      { src: '', dst: a.id, kind: 'death', t: 10, spell: '死亡', ...death },
      ...(cast ? [{ src: '', dst: a.id, kind: 'resurrect' as const, t: cast, spell: '复活' }] : []),
    ]
    return deathTimeline(f).get(a.id)
  }
  a.samples = [sample(9, 0, 0), sample(12, 0, 0, 100), sample(24, 0, 0, 100), sample(40, 0, 0, 30)]
  a.spec = 1487
  assert.deepEqual(downs({ loggedAt: 25 }), [{ t: 10, back: 40 }])
  assert.deepEqual(downs({}), [{ t: 10, back: 40 }])
  // Cancelled early, or no spirit at all: the log says so.
  assert.deepEqual(downs({ loggedAt: 13 }), [{ t: 10, back: 24 }])
  assert.deepEqual(downs({}, 11), [{ t: 10, back: 12 }])
  assert.equal(defeated(deathTimeline(f), a, 11.9), true)
  assert.equal(defeated(deathTimeline(f), a, 12), false)
  // Nobody else gets up as a spirit.
  a.spec = 1482
  assert.deepEqual(downs({}), [{ t: 10, back: 12 }])
  // Without a single sample the cast is all there is.
  a.samples = []
  assert.deepEqual([downs({}, 30), downs({})], [[{ t: 10, back: 30 }], [{ t: 10, back: Infinity }]])
})
test('回放阵亡从 6 秒前播放并跟随队员，没有坐标的队员和首领不锁定镜头', () => {
  const f = demo(),
    member = f.actors.find((a) => a.kind === 'player')!,
    boss = f.actors.find((a) => a.kind === 'boss')!
  const open = (dst: string, t: number) => {
    let call: unknown[] = []
    watchDeath((...args) => (call = args), roster(f, false), { src: '', dst, kind: 'death', t, spell: '死亡' })
    return call
  }
  assert.deepEqual(open(member.id, 20), [14, member.id, true])
  assert.deepEqual(open(member.id, 2.5), [0, member.id, true])
  assert.deepEqual(open(boss.id, 20), [14, undefined, true])
  member.samples = []
  assert.deepEqual(open(member.id, 20), [14, undefined, true])
})
test('地面标记只在放置到移除间显示，不改变战场范围', () => {
  const f: Fight = demo(),
    old = frame(f)
  f.markers = [
    { t: 3, end: 5, x: 600, y: 400, icon: 0 },
    { t: 5, x: 612, y: 415, icon: 7 },
  ]
  assert.equal(flags(f, 2).length, 0)
  assert.deepEqual(
    flags(f, 3).map((m) => m.icon),
    [0],
  )
  assert.deepEqual(
    flags(f, 5).map((m) => m.icon),
    [7],
  )
  assert.deepEqual(frame(f), old)
})

test('悬停提示给出成员到最近存活首领的距离，阵亡和失联的首领不计', () => {
  const unit = (kind: 'player' | 'boss', x: number, y: number, more = {}) =>
    ({
      a: { id: kind + x, kind, name: kind, samples: [] },
      s: { t: 10, x, y, hp: 50, max: 100, facing: 0 },
      x: 0,
      y: 0,
      anchor: { x: 0, y: 0 },
      index: 0,
      radius: 10,
      dead: false,
      stale: false,
      ...more,
    }) as unknown as Parameters<typeof bossDistance>[0]
  const me = unit('player', 0, 0)
  const all = [
    me,
    unit('boss', 3, 4),
    unit('boss', 1, 0, { dead: true }),
    unit('boss', 0, 2, { stale: true }),
    unit('player', 0, 1),
  ]
  assert.equal(bossDistance(me, all), 5)
  assert.equal(bossDistance(all[1], all), undefined)
  assert.equal(bossDistance(me, [me]), undefined)
  const r = { name: () => '成员' } as unknown as Parameters<typeof tooltip>[2]
  assert.match(tooltip(me, 10.5, r, all), /距首领 5\.0 码/)
  assert.doesNotMatch(tooltip(me, 10.5, r), /距首领/)
  assert.doesNotMatch(tooltip({ ...me, dead: true }, 10.5, r, all), /距首领/)
})

const unit = (
  id: string,
  kind: 'player' | 'boss' | 'enemy',
  x: number,
  y: number,
  more: Partial<Unit> = {},
): Unit => ({
  a: { id, kind, name: id, samples: [] },
  s: sample(10, x, y),
  dead: false,
  stale: false,
  ...more,
})
test('测距按码计算，端点跟随单位或固定在地图上，单位不在场时不出结果', () => {
  assert.equal(yards({ x: 0, y: 0 }, { x: 3, y: 4 }), 5)
  const units = [
    unit('甲', 'player', 0, 0),
    unit('乙', 'player', 3, 4),
    unit('失联', 'player', 0, 9, { stale: true }),
    unit('阵亡', 'player', 0, 12, { dead: true }),
  ]
  const between = (a: Ruler['a'], b: Ruler['b'], who = units) => span({ slot: 0, a, b }, who)
  // 两端都跟随单位：单位移动后距离跟着变
  assert.deepEqual(between({ id: '甲' }, { id: '乙' }), {
    a: units[0].s,
    b: units[1].s,
    yards: 5,
    faded: false,
  })
  const later = [units[0], unit('乙', 'player', 6, 8)]
  assert.equal(between({ id: '甲' }, { id: '乙' }, later)!.yards, 10)
  // 固定点不需要任何单位在场，也可以一端跟随一端固定
  assert.equal(between({ x: 0, y: 0 }, { x: 6, y: 8 }, [])!.yards, 10)
  assert.equal(between({ id: '乙' }, { x: 3, y: 0 })!.yards, 4)
  // 跟随的单位不在场：没有结果；最后位置过旧：照常测量但标记为淡化；阵亡者的位置仍可测
  assert.equal(between({ id: '甲' }, { id: '不在场' }), undefined)
  assert.equal(between({ id: '不在场' }, { x: 1, y: 1 }), undefined)
  assert.deepEqual(
    [between({ id: '甲' }, { id: '失联' })!.yards, between({ id: '甲' }, { id: '失联' })!.faded],
    [9, true],
  )
  assert.deepEqual(
    [between({ id: '阵亡' }, { id: '甲' })!.yards, between({ id: '阵亡' }, { id: '甲' })!.faded],
    [12, false],
  )
  assert.equal(locate({ id: '乙' }, units)!.unit, units[1])
  assert.deepEqual(locate({ x: 7, y: -2 }, units), { spot: { x: 7, y: -2 } })
  assert.equal(locate({ id: '不在场' }, units), undefined)
  // 同一个单位或同一个固定点算同一端
  assert.ok(same({ id: '甲' }, { id: '甲' }))
  assert.ok(same({ x: 1, y: 2 }, { x: 1, y: 2 }))
  assert.ok(!same({ id: '甲' }, { id: '乙' }))
  assert.ok(!same({ x: 1, y: 2 }, { x: 1, y: 3 }))
  assert.ok(!same({ id: '甲' }, { x: 0, y: 0 }))
  // 点在地面上的位置允许有一点偏差
  assert.ok(same({ x: 1, y: 2 }, { x: 1.6, y: 2.5 }, 1))
  assert.ok(!same({ x: 1, y: 2 }, { x: 3, y: 2 }, 1))
  assert.ok(!same({ id: '甲' }, { x: 0, y: 0 }, 5))
})
test('范围圈统计圈内的其他单位，不计圆心单位、阵亡、失联和未显示的小怪', () => {
  const shown = [
    unit('首领', 'boss', 0, 0),
    unit('近', 'player', 3, 4),
    unit('边上', 'player', 10, 0),
    unit('圈外', 'player', 10.1, 0),
    unit('阵亡', 'player', 1, 1, { dead: true }),
    unit('失联', 'player', 2, 2, { stale: true }),
    unit('小怪', 'enemy', 0, 6),
  ]
  const ring = (at: Ring['at'], radius: number): Ring => ({ slot: 0, at, radius })
  const names = (r: Ring, who = shown) => reach(r, who)!.inside.map((u) => u.a.id)
  // 圆心跟随首领：首领自己不算，正好在边上的算在内
  const onBoss = reach(ring({ id: '首领' }, 10), shown)!
  assert.deepEqual(names(ring({ id: '首领' }, 10)), ['近', '边上', '小怪'])
  assert.deepEqual([onBoss.players, onBoss.enemies, onBoss.faded], [2, 1, false])
  assert.equal(onBoss.unit, shown[0])
  assert.deepEqual(onBoss.at, shown[0].s)
  assert.deepEqual(names(ring({ id: '首领' }, 5)), ['近'])
  assert.deepEqual(names(ring({ id: '首领' }, 4.9)), [])
  // 固定在地图上的圈：首领也是圈内单位
  const pinned = reach(ring({ x: 0, y: 0 }, 10), shown)!
  assert.deepEqual([pinned.players, pinned.enemies, pinned.unit], [2, 2, undefined])
  // 跟随成员：圈内的首领和小怪算敌方
  assert.deepEqual(names(ring({ id: '近' }, 5)), ['首领', '小怪'])
  // 小怪开关关闭时回放不把小怪交给工具，自然不计数
  const hidden = shown.filter((u) => u.a.kind !== 'enemy')
  assert.equal(reach(ring({ id: '首领' }, 10), hidden)!.enemies, 0)
  assert.equal(reach(ring({ id: '小怪' }, 10), hidden), undefined)
  // 圆心单位失联：照常统计但淡化；圆心单位不在场：没有结果
  assert.equal(reach(ring({ id: '失联' }, 3), shown)!.faded, true)
  assert.deepEqual(names(ring({ id: '失联' }, 3)), ['首领', '近'])
  assert.equal(reach(ring({ id: '不在场' }, 10), shown), undefined)
  // 读数：成员在前，首领和小怪合计为敌方
  assert.equal(reachText(onBoss, false), '圈内 2 人 · 敌方 1')
  assert.equal(reachText(onBoss, true), '2 inside · 1 foe')
  assert.equal(reachText(pinned, true), '2 inside · 2 foes')
  assert.equal(reachText(reach(ring({ id: '首领' }, 1), shown)!, false), '圈内 0 人')
  assert.equal(reachText(reach(ring({ id: '首领' }, 1), shown)!, true), '0 inside')
})
test('测距和范围圈各最多四个，编号复用空位，满了挤掉最早的，重复点同一个圈会移除它', () => {
  assert.equal(limit, 4)
  const at = (n: number) => ({ at: { x: n, y: 0 }, radius: 10 })
  let rings: Ring[] = []
  for (let n = 0; n < 4; n++) rings = place(rings, at(n))
  assert.deepEqual(
    rings.map((r) => r.slot),
    [0, 1, 2, 3],
  )
  // 移除中间一个后，新的拿到最小的空编号，排在列表最后
  rings = place(
    rings.filter((r) => r.slot !== 1),
    at(9),
  )
  assert.deepEqual(
    rings.map((r) => [r.slot, (r.at as { x: number }).x]),
    [
      [0, 0],
      [2, 2],
      [3, 3],
      [1, 9],
    ],
  )
  // 第五个挤掉最早放下的那个，并接手它的编号
  rings = place(rings, at(5))
  assert.deepEqual(
    rings.map((r) => [r.slot, (r.at as { x: number }).x]),
    [
      [2, 2],
      [3, 3],
      [1, 9],
      [0, 5],
    ],
  )
  let rulers: Ruler[] = []
  for (let n = 0; n < 7; n++) rulers = place(rulers, { a: { id: 'a' + n }, b: { x: n, y: n } })
  assert.equal(rulers.length, 4)
  assert.deepEqual(
    rulers.map((r) => (r.a as { id: string }).id),
    ['a3', 'a4', 'a5', 'a6'],
  )
  assert.equal(new Set(rulers.map((r) => r.slot)).size, 4)
  // 同一单位、同一半径再点一次是移除；半径不同或单位不同则再放一个
  let own = toggleRing([], { at: { id: '甲' }, radius: 8 })
  assert.equal(own.length, 1)
  own = toggleRing(own, { at: { id: '甲' }, radius: 10, label: ['技能', 'Ability'] })
  own = toggleRing(own, { at: { id: '乙' }, radius: 8 })
  assert.deepEqual(
    own.map((r) => [(r.at as { id: string }).id, r.radius, cardName(r.label, true)]),
    [
      ['甲', 8, ''],
      ['甲', 10, 'Ability'],
      ['乙', 8, ''],
    ],
  )
  own = toggleRing(own, { at: { id: '甲' }, radius: 8 })
  assert.deepEqual(
    own.map((r) => [(r.at as { id: string }).id, r.radius]),
    [
      ['甲', 10],
      ['乙', 8],
    ],
  )
  const pinned = toggleRing([], { at: { x: 1, y: 2 }, radius: 5 })
  assert.deepEqual(toggleRing(pinned, { at: { x: 1, y: 2 }, radius: 5 }), [])
  assert.equal(toggleRing(pinned, { at: { x: 1, y: 2.5 }, radius: 5 }).length, 2)
  // 固定在地面上的圈：再点圆心附近就移除，点远处则新加一个
  let ground = toggleRing([], { at: { x: 10, y: 10 }, radius: 5 }, 1)
  ground = toggleRing(ground, { at: { x: 10.4, y: 9.7 }, radius: 5 }, 1)
  assert.equal(ground.length, 0)
  ground = toggleRing([], { at: { x: 10, y: 10 }, radius: 5 }, 1)
  ground = toggleRing(ground, { at: { x: 14, y: 10 }, radius: 5 }, 1)
  assert.equal(ground.length, 2)
})
test('自定义半径限制在 1 到 100 码并取半码，预设半径都在范围内', () => {
  assert.deepEqual(
    [0, -3, 0.4, 1, 7, 12.2, 12.4, 12.74, 99.9, 250, NaN, Infinity].map(tidy),
    [1, 1, 1, 1, 7, 12, 12.5, 12.5, 100, 100, 10, 10],
  )
  assert.deepEqual(presets, [5, 8, 10, 15, 20, 30, 40])
  assert.ok(presets.every((n) => tidy(n) === n))
  assert.deepEqual(
    [yd(10, false), yd(12.5, false), yd(8, true), yd(2.5, true)],
    ['10 码', '12.5 码', '8 yd', '2.5 yd'],
  )
})
test('从攻略文字里读出码数，秒数、百分比、层数和超出范围的数字不算', () => {
  assert.deepEqual(ranges('分散 10 码，持续 8 秒，叠到 3 层后换嘲'), [10])
  assert.deepEqual(ranges('点名后跑出 8 到 10 码，30% 血量转阶段'), [8, 10])
  assert.deepEqual(ranges('5-8码内的成员一起分担，45 度扇形'), [5, 8])
  assert.deepEqual(ranges('保持2.5码以上间距'), [2.5])
  assert.deepEqual(
    ranges('A 15-yard cone, then 20 yards of knockback; stay 8 yd apart for 12 seconds.'),
    [15, 20, 8],
  )
  assert.deepEqual(ranges('Stack within 6 yards, or 40yds from the 2 adds at 35% health'), [6, 40])
  assert.deepEqual(ranges('Move 10 to 15 yards away'), [10, 15])
  // 同一个数只留一次；小于 1 码和大于 100 码的不是可画的范围
  assert.deepEqual(ranges('100 码、0.5 码、120 码、10 码，再退 10 码'), [100, 10])
  assert.deepEqual(ranges('没有任何范围：3 秒后爆炸，第 2 阶段 50% 能量，射程很远'), [])
  assert.deepEqual(ranges(''), [])
})
test('攻略快捷半径按技能卡片给出，中英文任一处提到的码数都算，没有码数的卡片不出现', () => {
  const cards: Mechanic[] = [
    {
      name: ['测试爆破', 'Test Blast'],
      what: ['对目标周围 10 码造成伤害', 'Hits everyone within 10 yards'],
      how: ['被点名的人离开人群 10 码', 'Move 10 yards out'],
    },
    {
      name: ['测试冲锋', 'Test Charge'],
      what: ['3 秒后冲锋', 'Charges after 3 sec'],
      how: ['躲开', 'Dodge'],
    },
    {
      name: ['测试锁链', 'Test Chains'],
      what: ['连接 8 码内的成员', 'Links nearby players'],
      how: ['拉开到 30 码以外', 'Run 30 yards apart'],
    },
  ]
  const picks = guideRanges(cards)
  assert.deepEqual(
    picks.map((p) => [cardName(p.card, false), cardName(p.card, true), p.radius]),
    [
      ['测试爆破', 'Test Blast', 10],
      ['测试锁链', 'Test Chains', 8],
      ['测试锁链', 'Test Chains', 30],
    ],
  )
  // 快捷半径记住的是卡片本身，切换语言后圈上的名字跟着换；没有英文名时用中文名
  assert.equal(picks[0].card, cards[0].name)
  assert.equal(cardName(['只有中文', ''], true), '只有中文')
  assert.equal(cardName(undefined, false), '')
  assert.equal(guideRanges(cards, 2).length, 2)
  assert.deepEqual(guideRanges(undefined), [])
  assert.deepEqual(guideRanges([]), [])
  // 内置攻略：每个首领给出的快捷半径数量有限、半径可画、中英文都有名字
  let offered = 0
  for (const [id, guide] of Object.entries(guides)) {
    const found = guideRanges(guide.mechanics)
    offered += found.length
    assert.ok(found.length <= 8, id + ' 的快捷半径过多')
    for (const pick of found) {
      assert.ok(cardName(pick.card, false) && cardName(pick.card, true), id)
      assert.ok(pick.radius >= 1 && pick.radius <= 100 && tidy(pick.radius) === pick.radius, id)
    }
  }
  assert.ok(offered > 0)
})
test('交给测距工具的单位与回放显示的一致：小怪看开关，离场的小怪消失，成员失联只淡化', () => {
  const f = demo(),
    life = deathTimeline(f),
    boss = f.actors.find((a) => a.kind === 'boss')!
  f.actors.push({
    id: 'Creature-add',
    name: '小怪',
    kind: 'enemy',
    samples: [sample(4, 10, 10), sample(6, 12, 10)],
  })
  const kinds = (t: number, adds: boolean) =>
    Object.fromEntries(
      ['player', 'boss', 'enemy', 'pet'].map((kind) => [
        kind,
        unitsAt(f, t, life, adds).filter((u) => u.a.kind === kind).length,
      ]),
    )
  // 首次采样之前谁都不在；宠物从不上图
  assert.equal(unitsAt(f, 1, life, true).length, 0)
  assert.deepEqual(kinds(5, false), { player: 20, boss: 1, enemy: 0, pet: 0 })
  assert.deepEqual(kinds(5, true), { player: 20, boss: 1, enemy: 1, pet: 0 })
  // 位置按时间在两次采样之间插值
  const add = (t: number) => unitsAt(f, t, life, true).find((u) => u.a.kind === 'enemy')
  assert.deepEqual([add(5)!.s.x, add(5)!.s.y, add(5)!.stale], [11, 10, false])
  // 小怪最后一次采样超过 5 秒算失联，超过 8 秒从图上消失
  assert.equal(add(12)!.stale, true)
  assert.equal(add(14.5), undefined)
  const position = sample(6, 12, 10)
  assert.equal(spawnStatus(undefined, false, 3), 'pending')
  assert.equal(spawnStatus(position, false, 14), 'visible')
  assert.equal(spawnStatus(position, false, 14.5), 'expired')
  assert.equal(spawnStatus(position, true, 7), 'dead')
  // 成员不会消失：最后位置过旧时标记失联，阵亡状态与回放一致
  const last = f.actors.find((a) => a.kind === 'player' && a.samples.at(-1)!.t < 20)!
  const late = unitsAt(f, 29, life, false)
  assert.equal(late.length, 21)
  for (const u of late) assert.equal(u.dead, defeated(life, u.a, 29))
  const gone = late.find((u) => u.a === last)!
  assert.equal(gone.stale, !gone.dead)
  assert.equal(late.find((u) => u.a === boss)!.stale, false)
})
test('散开检查只在存活成员坐标齐全时显示无人过近，缺样仍保留已知的过近证据', () => {
  const f = demo()
  const life = deathTimeline(f)
  const team = roster(f, true).team.slice(0, 3)
  const units = team.map((a) => ({ a, stale: false, dead: false, close: false }))
  const read = () => spreadReading(units, team, life, 5)
  assert.equal(read(), 'clear')
  units[2].stale = true
  assert.equal(read(), 'partial')
  units[0].close = units[1].close = true
  assert.equal(read(), 2)
  units[0].stale = true
  assert.equal(read(), 'insufficient')
  units[1].stale = true
  assert.equal(read(), 'insufficient')
  assert.equal(spreadReading([], team, life, 0), 'insufficient')
})
test('画布像素与地图坐标可以互相换算，测距标签只取线段在画面内的部分', () => {
  const bounds = { x: 10, y: -20, w: 120, h: 80 }
  for (const [zoom, pan] of [
    [1, { x: 0, y: 0 }],
    [1.7, { x: 33, y: -12 }],
    [0.45, { x: -200, y: 90 }],
  ] as const) {
    const view = projection(800, 500, bounds, zoom, pan)
    for (const p of [
      { x: 0, y: 0 },
      { x: 144.4, y: -85.7 },
      { x: -30, y: 61.25 },
    ]) {
      const back = view.at(view.pos(p))
      assert.ok(Math.abs(back.x - p.x) < 1e-9 && Math.abs(back.y - p.y) < 1e-9)
    }
    // 画布上的距离等于码数乘以每码像素
    const a = view.pos({ x: 0, y: 0 }),
      b = view.pos({ x: 3, y: 4 })
    assert.ok(Math.abs(Math.hypot(a.x - b.x, a.y - b.y) - 5 * view.scale) < 1e-9)
  }
  const frame: [number, number, number, number] = [0, 0, 20, 10]
  assert.deepEqual(clip({ x: 2, y: 3 }, { x: 18, y: 9 }, frame), [
    { x: 2, y: 3 },
    { x: 18, y: 9 },
  ])
  assert.deepEqual(clip({ x: -10, y: 5 }, { x: 30, y: 5 }, frame), [
    { x: 0, y: 5 },
    { x: 20, y: 5 },
  ])
  assert.deepEqual(clip({ x: 10, y: -10 }, { x: 10, y: 5 }, frame), [
    { x: 10, y: 0 },
    { x: 10, y: 5 },
  ])
  assert.deepEqual(clip({ x: -10, y: -10 }, { x: 30, y: 30 }, frame), [
    { x: 0, y: 0 },
    { x: 10, y: 10 },
  ])
  assert.equal(clip({ x: -10, y: 50 }, { x: 30, y: 50 }, frame), null)
  assert.equal(clip({ x: -5, y: 2 }, { x: -1, y: 8 }, frame), null)
  assert.equal(clip({ x: 25, y: -5 }, { x: 40, y: 20 }, frame), null)
  assert.deepEqual(clip({ x: 5, y: 5 }, { x: 5, y: 5 }, frame), [
    { x: 5, y: 5 },
    { x: 5, y: 5 },
  ])
})

test('精确落点为四十个重叠点找姓名空位，避开界面、圆点和其他姓名', () => {
  const blocked: [number, number, number, number][] = [
    [0, 0, 720, 54], [0, 368, 720, 414], [350, 196, 370, 216], [580, 0, 720, 98],
  ]
  for (let i = 0; i < 40; i++) {
    const spot = exactLabel(360, 206, 32, 720, 414, blocked)
    assert.ok(spot)
    const { x, y } = spot
    assert.ok(x >= 32 && x <= 688 && y >= 62 && y <= 360)
    assert.ok(blocked.every(([l, u, r, b]) => x - 32 >= r || x + 32 <= l || y - 8 >= b || y + 8 <= u))
    blocked.push([x - 32, y - 8, x + 32, y + 8])
  }
  assert.equal(exactLabel(-20, 80, 32, 720, 414, blocked), undefined)
  assert.equal(exactLabel(80, 80, 81, 160, 414, []), undefined)
})
