import test from 'node:test'
import assert from 'node:assert/strict'
import { roster } from '../src/analysis.ts'
import { guideFor } from '../src/guidebook.ts'
import { reviewFight, adviceFor, movementEvidence } from '../src/reviewRules.ts'
import type { Fight, LogEvent, Actor, EventKind } from '../src/model.ts'

const log = (
  t: number,
  kind: EventKind,
  spellId: number,
  src = 'boss',
  dst = '',
  amount = 0,
): LogEvent => ({ t, kind, spellId, src, dst, amount, spell: 'Test ' + spellId })
const hit = (t: number, id: number, dst: string, src = 'boss') =>
  log(t, 'damage', id, src, dst, 400)
const died = (t: number, dst: string) => log(t, 'death', 0, '', dst)
const data = (encounter: number, events: LogEvent[]): Fight => ({
  id: 'run',
  file: 'generated',
  zone: 'zone',
  encounter,
  name: 'test',
  started: '2026-01-01',
  duration: 80,
  difficulty: 1,
  size: 5,
  result: 'wipe',
  actors: ['boss', 'add', 'a', 'b', 'c', 'd', 'e'].map(
    (id): Actor => ({
      id,
      name: id,
      kind: id === 'boss' ? 'boss' : id === 'add' ? 'enemy' : 'player',
      samples: [],
    }),
  ),
  events,
  advanced: true,
})
function review(f: Fight) {
  return reviewFight(f, roster(f, true))
}

test('团灭寻找第一波多人减员，回查漏断读条，不把被打断的队友当成责任人', () => {
  const f = data(3346, [
    log(5, 'start', 1269546),
    log(7, 'cast', 1269546),
    log(7.01, 'interrupt', 1269546, 'boss', 'a'),
    hit(7.02, 1269546, 'a'),
    hit(7.03, 1269546, 'b'),
    died(7.04, 'a'),
    died(7.05, 'b'),
    died(45, 'c'),
    died(45, 'd'),
    died(45, 'e'),
  ])
  const { lead, cause } = review(f)
  assert.equal(cause?.cluster.length, 2)
  assert.equal(cause?.common.length, 2)
  assert.equal(lead?.kind, 'interrupt')
  assert.equal(lead?.focus, undefined)
  assert.equal(lead?.deaths.length, 2)
  assert.deepEqual(lead?.affected, ['a', 'b'])
  assert.ok(lead?.evidence.every((e) => f.events.includes(e)))
  // The advice is the Shriek card's own answer, word for word.
  const shriek = guideFor(3346)!.mechanics!.find((m) => m.ids?.includes(1269546))!
  assert.equal(adviceFor(lead!, f, true), shriek.how[1])
  assert.equal(adviceFor(lead!, f, false), shriek.how[0])
})

test('断条必须有开始和成功，临时取消、免疫读条和其他怪物同名技能均不算', () => {
  const kick = { ...log(3, 'interrupt', 2139, 'a', 'boss'), extraId: 700, extra: 'Test 700' }
  const events = [
    log(2, 'start', 700),
    kick,
    log(5, 'start', 700, 'add'),
    log(6, 'cast', 700, 'add'),
    log(7, 'start', 701),
    log(8, 'cast', 701),
    log(10, 'start', 700),
    log(11, 'start', 700),
    log(12, 'miss', 2139, 'c', 'boss'),
    log(13, 'cast', 700),
    log(15, 'start', 700),
  ]
  const { issues } = review(data(0, events))
  assert.equal(issues.length, 1)
  assert.equal(issues[0].event.t, 13)
  assert.equal(issues[0].rotation?.[0].by, 'a')
  assert.equal(issues[0].attempts?.[0].src, 'c')
  assert.equal(issues[0].rotation?.length, 2)
  assert.equal(review(data(477, [log(9, 'cast', 17274)])).issues.length, 0)
})
test('站位按遭遇及技能编号核对，同一轮的箭雨只在重复承伤时标记', () => {
  const arr = [
    hit(1, 1272606, 'a'),
    hit(2, 1272606, 'b'),
    hit(3, 1272606, 'b'),
    hit(4, 1272606, 'b'),
    died(4.1, 'b'),
  ]
  const { issues } = review(data(3340, arr))
  const standing = issues.filter((i) => i.kind === 'position')
  assert.equal(standing.length, 1)
  assert.equal(standing[0].focus, 'b')
  assert.equal(standing[0].hits.length, 3)
  assert.equal(standing[0].deaths.length, 1)
  assert.equal(review(data(3337, arr)).issues.length, 1)
  assert.equal(review(data(3341, [log(8, 'debuff', 1294728, 'boss', 'a')])).issues.length, 0)
})
test('碎裂之魂排除自伤与无关友伤。站位差距只用新鲜样本，阵亡重叠不重复归因', () => {
  const f = data(3346, [
    log(2, 'debuff', 1269555, 'boss', 'a'),
    hit(7, 1269557, 'a', 'a'),
    hit(7, 1269557, 'b', 'a'),
    hit(7, 1269557, 'c', 'a'),
    hit(7, 1269557, 'b', 'c'),
    died(7.08, 'b'),
    hit(9, 6940, 'd', 'c'),
  ])
  const { issues } = review(f)
  const sample = (t: number, x: number) => ({ t, x, y: 1, hp: 100, max: 200, facing: 0 })
  const r = roster(f, true)
  r.actors.get('a')!.samples = [sample(5, 0), sample(7, 3)]
  r.actors.get('b')!.samples = [sample(7, 5)]
  r.actors.get('c')!.samples = [sample(5, 4)]
  assert.equal(issues.length, 3)
  assert.deepEqual(issues[0].affected, ['b', 'c'])
  assert.equal(issues[0].deaths.length, 0)
  assert.equal(issues[1].deaths.length, 1)
  assert.deepEqual(movementEvidence(r, issues[0]), {
    change: { yards: 3, seconds: 2 },
    nearby: { id: 'b', yards: 2 },
  })
  assert.equal(movementEvidence(r, issues[1]), undefined)
})
test('真菌感染末次伤害与未驱散有关时显示线索，瞬间致死及已驱散时不提醒', () => {
  const initial = log(10, 'debuff', 1258971, 'boss', 'b'),
    dmg = hit(12, 1258971, 'b'),
    loss = died(12.02, 'b')
  assert.equal(review(data(3344, [initial, dmg, loss])).lead?.kind, 'dispel')
  assert.equal(review(data(3344, [{ ...initial, t: 11.99 }, dmg, loss])).lead?.kind, 'death')
  const clean = { ...log(11, 'dispel', 1, 'c', 'b'), extraId: 1258971 }
  assert.equal(review(data(3344, [initial, clean, dmg, loss])).lead?.kind, 'death')
  assert.equal(
    review(
      data(3346, [log(1, 'debuff', 1289435, 'boss', 'a'), log(13, 'debuff', 1289434, 'boss', 'a')]),
    ).lead?.kind,
    'dispel',
  )
})
test('奥术宝珠区分接触、全团爆炸和末次伤害。无死亡的快速重置保持未知', () => {
  const f = data(3487, [
    hit(9, 1295764, 'a'),
    hit(10, 1297881, 'a'),
    hit(10, 1297881, 'b'),
    died(10.1, 'a'),
    died(10.1, 'b'),
  ])
  const { lead } = review(f)
  assert.equal(lead?.kind, 'raid')
  assert.equal(lead?.prior?.length, 1)
  assert.equal(lead?.deaths.length, 2)
  assert.equal(lead?.focus, undefined)
  const reset = review(data(3490, []))
  assert.equal(reset.cause, undefined)
  assert.equal(reset.issues.length, 0)
  assert.equal(review({ ...f, result: 'kill' }).cause, undefined)
})
test('不同末次技能并列、陈旧伤害和复活后的重复死亡不造成虚假的共同原因', () => {
  const f = data(3346, [hit(5, 100, 'a'), hit(5, 100, 'b'), died(7, 'a'), died(7.1, 'b')])
  assert.equal(review(f).cause?.common.length, 0)
  assert.equal(review(data(0, [died(1, 'a'), died(2, 'a')])).cause?.cluster.length, 0)
  const tie = data(
    0,
    ['a', 'b', 'c', 'd'].flatMap((p, index) => [
      hit(5 + index, index < 2 ? 200 : 300, p),
      died(5.1 + index, p),
    ]),
  )
  assert.equal(review(tie).cause?.common.length, 0)
})
test('黑石塔下层 · 多人同轮结晶与顺劈才提示，排除仅坦克、光环刷新和其他敌人的同名伤害', () => {
  const cone = (t: number, dst: string) => log(t, 'debuff', 16104, 'boss', dst)
  const rows = review(
    data(270, [cone(1, 'a'), cone(5, 'b'), cone(5.03, 'a'), { ...cone(5.05, 'c'), extra: '刷新' }]),
  ).issues
  assert.equal(rows.length, 1)
  assert.deepEqual(rows[0].affected, ['b', 'a'])
  assert.equal(rows[0].kind, 'raid')
  assert.equal(rows[0].focus, undefined)
  assert.match(adviceFor(rows[0], data(270, []), true), /Crystallize/)
  const cleave = (t: number, target: string, src = 'boss') => ({
    ...hit(t, 1, target, src),
    spell: '顺劈斩',
  })
  assert.equal(review(data(269, [cleave(1, 'a'), cleave(1, 'b', 'add')])).issues.length, 0)
  assert.equal(review(data(269, [cleave(1, 'a'), cleave(1, 'b')])).issues.length, 1)
})
test('黑石塔上层 · 识别多人火焰击退和旋风斩，分开两次命中和首领编号', () => {
  const blasts = [hit(1, 16785, 'a'), hit(1.02, 16785, 'b')]
  const flame = review(data(3068, blasts)).lead!
  assert.equal(flame.kind, 'raid')
  assert.equal(flame.prior, undefined)
  assert.match(adviceFor(flame, data(3068, []), true), /Flamebreak/)
  assert.equal(review(data(270, blasts)).issues.length, 0)
  assert.equal(review(data(3068, [hit(1, 16785, 'a'), hit(2, 16785, 'b')])).issues.length, 0)
  const spin = blasts.map((row) => ({ ...row, spellId: 42, spell: 'Whirlwind' }))
  assert.equal(review(data(3063, spin)).issues.length, 1)
  assert.equal(review(data(3068, spin)).issues.length, 0)
})

test('同化只认实际掉血，连续自伤合并，走过水池和首领回血不能代替命中', () => {
  const e = [
    log(1, 'debuff', 1269532, 'a', 'a'),
    log(2, 'heal', 1269558, 'b', 'boss', 700),
    hit(3, 1269532, 'b', 'b'),
    hit(5, 1269532, 'b', 'b'),
    hit(6, 1269532, 'a', 'c'),
    hit(9, 1269532, 'b', 'b'),
  ]
  assert.deepEqual(
    review(data(3349, e)).issues.map((i) => [i.kind, i.focus, i.hits.length]),
    [
      ['position', 'b', 2],
      ['position', 'b', 1],
    ],
  )
  assert.equal(review(data(3348, e)).issues.length, 0)
})

test('恶毒跨越八秒死亡窗口时追溯到实际施加，区分致死前移除、成功驱散与复活', () => {
  const initial = log(1, 'debuff', 1269624, 'boss', 'b')
  const remove = log(12.999, 'remove', 1269624, 'boss', 'b')
  const hits = [1, 4, 7, 10, 13].map((t) => hit(t, 1269624, 'b'))
  const probe = (more: LogEvent[], start = initial) =>
    review(
      data(
        3349,
        [start, ...hits, ...more, died(13.03, 'b')].sort((a, b) => a.t - b.t),
      ),
    )
  const check = probe([remove])
  assert.equal(check.lead?.kind, 'dispel')
  assert.equal(check.lead?.event, initial)
  assert.equal(check.lead?.hits.length, 5)
  assert.equal(check.packets[0].damage, 1200)
  for (const other of [
    { ...remove, t: 6 },
    { ...log(6, 'dispel', 1, 'a', 'b'), extraId: 1269624 },
    died(6, 'b'),
    log(6, 'resurrect', 5, 'a', 'b'),
  ])
    assert.ok(!probe([other]).issues.some((i) => i.kind === 'dispel'))
  assert.equal(probe([], { ...initial, extra: '刷新' }).lead?.kind, 'death')
})

test('火息术按同一次命中多个不同目标归组，单独坦克中招不提示', () => {
  const arr = [
    hit(1, 18435, 'a'),
    hit(1.01, 18435, 'a'),
    hit(3, 18435, 'a'),
    hit(3.02, 18435, 'b'),
    died(3.04, 'b'),
  ]
  const item = review(data(1084, arr)).lead!
  assert.equal(item.kind, 'raid')
  assert.equal(item.event.t, 3)
  assert.deepEqual(item.affected, ['a', 'b'])
  assert.equal(item.focus, undefined)
  assert.equal(item.deaths.length, 1)
})
