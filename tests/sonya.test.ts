import test from 'node:test'
import assert from 'node:assert/strict'
import {
  beamMovement,
  firstTankLosses,
  ravenHistory,
  sonyaReport,
  sphereBuckets,
} from '../src/sonya.ts'
import { roster } from '../src/analysis.ts'
import { reviewFight } from '../src/reviewRules.ts'
import { attemptsTonight } from '../src/night.ts'
import type { Actor, Fight, LogEvent } from '../src/model.ts'

const tonight = (f: Fight, ...others: Fight[]) => attemptsTonight(f, [f, ...others], new Map())
const guid = (kind: number, serial = 1) => 'Creature-0-1-3052-1-' + kind + '-' + serial
const boss = guid(259912),
  big = guid(261108),
  little = guid(264530),
  another = guid(264530, 2)
const statue = guid(272552),
  second = guid(272553)
const ev = (
  t: number,
  kind: LogEvent['kind'],
  spellId: number,
  src: string,
  dst: string,
  amount = 0,
  extra?: string,
): LogEvent => ({
  t,
  kind,
  spellId,
  src,
  dst,
  amount,
  extra,
  spell: spellId ? 'Spell ' + spellId : '近战攻击',
})
const p3 = ev(30, 'cast', 1295565, boss, '')
function pull(events: LogEvent[], encounter = 3490): Fight {
  return {
    id: 'synthetic',
    encounter,
    name: 'test',
    file: 'unit',
    zone: 'zone',
    size: 10,
    difficulty: 243,
    duration: 80,
    result: 'wipe',
    started: '2026-12-01T18:00:00',
    advanced: true,
    events,
    actors: [boss, big, little, another, statue, second, 't', 'u', 'm', 'a', 'b', 'pet'].map(
      (id): Actor => ({
        id,
        kind:
          id === boss
            ? 'boss'
            : id === 'pet'
              ? 'pet'
              : id.startsWith('Creature')
                ? 'enemy'
                : 'player',
        owner: id === 'pet' ? 'a' : undefined,
        name: id,
        samples: [],
      }),
    ),
  }
}
test('索尼娅 · 仅匹配无限深穴首领，空片段不伪造 P3，按小魂 GUID 而非施法次数计数', () => {
  assert.equal(sonyaReport(pull([p3], 3489)), null)
  assert.equal(sonyaReport(pull([]))?.phase, null)
  const f = pull([
    p3,
    ev(35, 'cast', 1292604, little, 'm'),
    ev(36, 'damage', 1292604, little, 'm', 80),
    ev(40, 'damage', 1292604, little, 't', 20),
    ev(42, 'damage', 1292604, another, 'pet', 800),
    ev(48, 'damage', 1292604, boss, 'u', 400),
    ev(49, 'damage', 1292604, 'm', 't', 50),
  ])
  const z = sonyaReport(f)!,
    p = z.phase!
  assert.equal(sonyaReport(f), z)
  assert.deepEqual(
    p.spirits.map((x) => x.first),
    [35, 42],
  )
  assert.deepEqual([p.loss, p.targets.length, p.nonPlayer], [100, 2, 1])
  assert.ok(sonyaReport(pull([ev(41, 'damage', 1292604, little, 'm', 20)]))!.phase!.observed)
})
test('小魂的近战、受到攻击也能证明它已出现。同一只小魂不因后续施法多计，法球伤害单算', () => {
  const f = pull([
    p3,
    ev(32, 'miss', 0, little, 'a', 0, '免疫'),
    ev(33, 'damage', 123, 'a', another, 530),
    ev(34, 'cast', 1292604, little, 'm'),
    ev(35, 'damage', 1292604, little, 'm', 60),
  ])
  const p = sonyaReport(f)!.phase!
  assert.deepEqual(
    p.spirits.map((s) => [s.first, s.casts, s.loss]),
    [
      [32, 1, 60],
      [33, 0, 0],
    ],
  )
  assert.deepEqual([p.loss, p.immunes, p.orbs.length], [60, 0, 1])
})
test('法球 · 只认明确免疫和本人光环。无光环、全吸收、重复盾事件与其他未命中独立记录', () => {
  const p = sonyaReport(
    pull([
      p3,
      ev(34, 'cast', 11958, 'm', 'm'),
      ev(34.1, 'miss', 1292604, little, 'm', 0, '免疫'),
      ev(35, 'buff', 11958, 'm', 'm'),
      ev(35.1, 'miss', 1292604, little, 'm', 0, 'IMMUNE'),
      ev(35.2, 'miss', 1292604, little, 't', 0, '免疫'),
      ev(35.4, 'damage', 1292604, another, 't', 600),
      ev(36, 'absorb', 10901, 'a', 'm', 200),
      ev(36, 'miss', 1292604, little, 'm', 0, '吸收'),
      ev(37, 'miss', 1292604, little, 'm', 0, '抵抗'),
      ev(38, 'remove', 11958, 'm', 'm'),
      ev(39, 'buff', 17624, 'm', 'm'),
      ev(39.1, 'miss', 1292604, little, 'm', 0, '免疫'),
      ev(40, 'death', 0, '', 'm'),
      ev(41, 'miss', 1292604, little, 'm', 0, '免疫'),
    ]),
  )!.phase!
  const m = p.targets.find((x) => x.who === 'm')!
  assert.deepEqual([m.blocks, m.stones, m.otherImmune, m.absorbs, m.avoided], [1, 1, 2, 1, 1])
  assert.deepEqual(
    [p.immunes, p.loss, p.protections[0].leaks.length, p.protections[1].end],
    [5, 600, 1, 40],
  )
})
test('化身 · 按实际起止合并硬控，宠物归主人，失败、嘲讽和缺失结束均不加秒', () => {
  const p = sonyaReport(
    pull([
      p3,
      ev(33, 'debuff', 8983, 't', big),
      ev(34, 'debuff', 24394, 'pet', big),
      ev(35, 'debuff', 6795, 'u', big),
      ev(35.5, 'miss', 10308, 'm', big, 0, '未命中'),
      ev(36, 'remove', 8983, 't', big),
      ev(37, 'remove', 24394, 'pet', big),
      ev(38, 'remove', 6795, 'u', big),
      ev(41, 'debuff', 8643, 'b', big),
      ev(43, 'debuff', 20549, 't', boss),
      ev(44, 'death', 0, '', big),
    ]),
  )!.phase!
  assert.equal(p.stuns[1].by, 'a')
  assert.equal(p.stuns[1].overlap, 2)
  assert.deepEqual(
    [p.controls.length, p.stuns.length, p.covered, p.until, p.dead],
    [5, 3, 4, 44, true],
  )
  assert.equal(p.coverage, 4 / 14)
  assert.deepEqual(p.longest, { from: 37, to: 44 })
})
test('多人刀扇按轮次去重，排除流血、宠物和闪避，只有团队观察项', () => {
  const f = pull([
    ev(4, 'cast', 1292396, boss, ''),
    ev(4, 'damage', 1292396, boss, 'a', 20),
    ev(4, 'damage', 1292396, boss, 'a', 20),
    ev(4.01, 'miss', 1292396, boss, 'b', 0, '吸收'),
    ev(4.02, 'damage', 1292396, boss, 'pet', 21),
    ev(4.03, 'miss', 1292396, boss, 'm', 0, '躲闪'),
    { ...ev(7, 'damage', 1292396, boss, 'u', 10), periodic: true },
    ev(30, 'damage', 1292396, boss, 'u', 20),
  ])
  const z = sonyaReport(f)!
  assert.deepEqual([z.fans.length, z.multi.length], [2, 1])
  const findings = reviewFight(f, roster(f, false)).issues
  assert.equal(findings.length, 1)
  assert.equal(findings[0].kind, 'raid')
  assert.equal(findings[0].focus, undefined)
  assert.deepEqual(findings[0].affected, ['a', 'b'])
})
test('渡鸦印记 · 雕像独立分轮，两个来源同时各跳一次不算同线多跳，接触者不冒充点名', () => {
  const f = pull([
    ev(10, 'cast', 1308915, statue, statue),
    ev(10, 'cast', 1308915, second, second),
    ev(10.1, 'debuff', 1310753, statue, 'm'),
    ev(11, 'damage', 1310753, statue, 'm', 60),
    ev(11, 'damage', 1310753, second, 'm', 60),
    ev(12, 'damage', 1310753, second, 'u', 40),
    ev(13, 'damage', 1310753, second, 'u', 30),
    ev(14, 'cast', 1308915, second, 't'),
    ev(14.5, 'damage', 1310753, second, 'u', 30),
  ])
  const z = sonyaReport(f)!
  assert.equal(z.beams[0].target, undefined)
  assert.equal(z.beams[2].target, 't')
  assert.deepEqual(
    z.repeated.map((b) => b.repeats),
    [['u']],
  )
  const r = reviewFight(f, roster(f, false))
  assert.deepEqual(
    r.issues.map((i) => [i.focus, i.hits.length]),
    [['u', 2]],
  )
})
test('点名来自读条时的无来源施法，首个接触者与被点者可不同，单人单线有明确对应', () => {
  const f = pull([
    ev(10, 'start', 1308915, statue, ''),
    ev(10.1, 'cast', 1308908, '', 'm'),
    ev(13, 'cast', 1308915, statue, guid(271664)),
    ev(13.1, 'debuff', 1310753, statue, 'u'),
    ev(14.1, 'damage', 1310753, statue, 'u', 60),
    ev(15.1, 'damage', 1310753, statue, 'u', 20),
  ])
  f.actors.find((a) => a.id === 'm')!.samples = [
    { t: 10, x: 0, y: 0, hp: 1, max: 1, facing: 0 },
    { t: 13, x: 3, y: 4, hp: 1, max: 1, facing: 0 },
  ]
  const z = sonyaReport(f)!,
    v = z.volleys[0]
  assert.equal(z.beams[0].target, 'm')
  assert.deepEqual(
    [v.complete, v.release, v.marks[0].who, v.marks[0].loss, v.marks[0].move?.yards],
    [true, 13, 'm', 0, 5],
  )
  assert.deepEqual(
    v.others.map((o) => [o.who, o.loss, o.repeated]),
    [['u', 80, true]],
  )
  assert.equal(ravenHistory(tonight(f), f).find((x) => x.who === 'u')!.otherHits, 2)
})
test('双雕像按轮显示两位点名者，不猜线。两条各一跳与同一条多跳分开统计', () => {
  const f = pull([
    ev(10, 'start', 1308915, statue, ''),
    ev(10.05, 'start', 1308915, second, ''),
    ev(10.1, 'cast', 1308908, '', 't'),
    ev(10.2, 'cast', 1308908, '', 'u'),
    ev(13, 'cast', 1308915, second, guid(271664)),
    ev(13.02, 'cast', 1308915, statue, guid(271664)),
    ev(14, 'damage', 1310753, statue, 't', 60),
    ev(14, 'damage', 1310753, second, 't', 20),
    ev(14, 'damage', 1310753, second, 'u', 30),
    ev(15, 'damage', 1310753, second, 'u', 30),
  ])
  const v = sonyaReport(f)!.volleys[0]
  assert.ok(v.complete)
  assert.deepEqual(
    v.rays.map((w) => w.target),
    [undefined, undefined],
  )
  assert.deepEqual(
    v.marks.map((m) => [m.who, m.hits.length, m.repeated, m.loss]),
    [
      ['t', 2, false, 80],
      ['u', 2, true, 60],
    ],
  )
  assert.equal(v.loss, 140)
})
test('双点同一人只计一轮，未见发射、光环免疫与缺失点名不当成成功跑线', () => {
  const f = pull([
    ev(10, 'start', 1308915, statue, ''),
    ev(10, 'start', 1308915, second, ''),
    ev(10.1, 'cast', 1308908, '', 't'),
    ev(10.2, 'cast', 1308908, '', 't'),
    ev(13, 'cast', 1308915, second, guid(271664)),
    ev(13.02, 'cast', 1308915, statue, guid(271664)),
    ev(14, 'damage', 1310753, statue, 't', 60),
    ev(30, 'start', 1308915, statue, ''),
    ev(30, 'cast', 1308908, '', 'u'),
    ev(30.05, 'miss', 1308908, '', 'u', 0, '免疫'),
    ev(33, 'cast', 1308915, statue, guid(271664)),
    ev(55, 'start', 1308915, statue, ''),
    ev(55.1, 'cast', 1308908, '', 'u'),
    ev(59, 'cast', 1308915, second, guid(271664)),
    ev(65, 'cast', 1308908, 't', 'm'),
  ])
  const z = sonyaReport(f)!
  assert.equal(z.volleys.length, 3)
  assert.deepEqual(
    z.volleys.map((w) => [w.complete, w.marks.length, w.marks[0].calls]),
    [
      [true, 1, 2],
      [true, 1, 1],
      [false, 1, 1],
    ],
  )
  assert.equal(z.volleys[1].marks[0].missed?.extra, '免疫')
  assert.equal(z.beams.at(-1)!.target, undefined)
  const stats = (...others: Fight[]) =>
    ravenHistory(tonight(f, ...others), f).map((a) => [a.who, a.calls, a.rounds, a.loss])
  const at = (started: string, encounter = f.encounter) =>
    ({ ...f, id: started, file: 'mate', started, encounter })
  const once = [
    ['t', 2, 1, 60],
    ['u', 1, 1, 0],
  ]
  const twice = once.map(([who, ...n]) => [who, ...n.map((x) => 2 * +x)])
  assert.deepEqual(stats(), once)
  // Another log of the same evening counts, even past midnight. The next evening does not.
  assert.deepEqual(stats(at('2026-12-01T21:50:00')), twice)
  assert.deepEqual(stats(at('2026-12-02T00:30:00')), once)
  assert.deepEqual(stats(at('2026-12-01T21:30:00', 0), at('2026-12-02T00:30:00')), twice)
})
test('追踪线位移需要接触与末次伤害附近的两个坐标，不外推旧位置', () => {
  const f = pull([
    ev(10, 'cast', 1308915, statue, statue),
    ev(10.25, 'debuff', 1310753, statue, 'm'),
    ev(11.25, 'damage', 1310753, statue, 'm', 30),
    ev(12.25, 'damage', 1310753, statue, 'm', 40),
  ])
  const w = sonyaReport(f)!.beams[0]
  const m = f.actors.find((a) => a.id === 'm')!
  assert.equal(beamMovement(f, w, 'm'), undefined)
  m.samples = [
    { t: 10, x: 0, y: 0, hp: 100, max: 100, facing: 0 },
    { t: 12, x: 3, y: 4, hp: 50, max: 100, facing: 0 },
  ]
  assert.deepEqual(beamMovement(f, w, 'm'), { elapsed: 2, yards: 5 })
  m.samples[1].t = 11
  assert.equal(beamMovement(f, w, 'm'), undefined)
  m.samples[1].t = 12.5
  assert.equal(beamMovement(f, w, 'm'), undefined)
})
test('法球柱状图在首倒截止点恰好落入组边界时仅计一次，排除后续伤害与全吸收', () => {
  const events = [
    ev(29, 'damage', 1292604, little, 'm', 90),
    ev(30, 'miss', 1292604, little, 't', 0, '吸收'),
    ev(30, 'miss', 1292604, little, 'm', 0, '免疫'),
    ev(32, 'damage', 1292604, little, 't', 80),
    ev(34, 'damage', 1292604, little, 't', 10),
    ev(34.001, 'damage', 1292604, little, 't', 10),
  ]
  const { buckets } = sphereBuckets(events, 30, 34)
  assert.deepEqual(
    buckets.map((b) => [b.hits, b.loss, b.immune]),
    [
      [0, 0, 1],
      [2, 90, 0],
    ],
  )
  assert.equal(sphereBuckets(events, 30, 30).buckets[0].immune, 1)
})
test('P3 倒坦 · 减甲、双目标、法球、治疗与吸收分开，复活后第二次死亡重新截窗', () => {
  const f = pull(
    [1, 3, 5]
      .map((t) => ev(t, 'damage', 0, boss, 't', 100))
      .concat([
        p3,
        ev(32, 'damage', 1292604, little, 't', 300),
        ev(33, 'debuff', 1292387, boss, 't'),
        ev(34, 'damage', 0, big, 't', 500),
        ev(35, 'heal', 123, 'a', 't', 140),
        ev(36, 'damage', 1292604, little, 't', 400),
        ev(37, 'absorb', 10900, 'a', 't', 150),
        ev(38, 'damage', 0, boss, 't', 800),
        ev(38.01, 'remove', 1292387, boss, 't'),
        ev(38.02, 'death', 0, '', 't'),
        ev(39, 'resurrect', 1, 'a', 't'),
        ev(40, 'damage', 1292604, another, 't', 330),
        ev(40.02, 'death', 0, '', 't'),
      ]),
  )
  const p = sonyaReport(f)!.phase!
  assert.deepEqual(p.tanks, ['t'])
  assert.equal(p.beforeSpirits, 1)
  assert.equal(p.beforeLoss, 700)
  const [a, b] = p.recaps
  assert.deepEqual(
    [a.damage, a.healing, a.absorbed, a.orbLoss, a.meleeLoss, a.both, a.armorHits.length],
    [1700, 140, 150, 400, 1300, true, 2],
  )
  assert.equal(a.source, 'boss')
  assert.deepEqual(
    [a.armorBoss.length, a.armorAvatar.length, a.orbFinal, b.orbFinal],
    [1, 1, false, true],
  )
  assert.deepEqual([b.damage, b.healing, b.absorbed, b.orbLoss, b.both], [330, 0, 0, 330, false])
})
test('首次倒坦按同文件同难度逐把统计。复活后再死不入样，减甲与法球收尾允许重叠', () => {
  const events = [1, 3, 5].map((t) => ev(t, 'damage', 0, boss, 't', 100))
  const f = pull([
    ...events,
    p3,
    ev(31, 'debuff', 1292387, boss, 't'),
    ev(32, 'damage', 0, big, 't', 90),
    ev(33, 'damage', 1292604, little, 't', 90),
    ev(33.1, 'death', 0, '', 't'),
    ev(36, 'death', 0, '', 't'),
  ])
  const g = pull([
    ...events,
    p3,
    ev(33, 'damage', 0, boss, 't', 80),
    ev(33.05, 'death', 0, '', 't'),
  ])
  // Reset at once, with nothing logged between its two markers.
  const reset = { ...pull([]), id: 'reset', duration: 1 }
  const a = firstTankLosses(tonight(
    f, { ...f, started: '2026-12-03T18:00:00' }, reset, { ...f, difficulty: 99 }, pull([p3]), g, pull([p3], 3333),
  ))
  assert.deepEqual(
    [a.rows.length, a.armor, a.boss, a.avatar, a.both, a.spheres],
    [2, 1, 0, 1, 0, 1],
  )
  assert.deepEqual(
    // The pull of the other difficulty has the second number, and the reset has none.
    a.rows.map((r) => r.attempt),
    [1, 4],
  )
})
