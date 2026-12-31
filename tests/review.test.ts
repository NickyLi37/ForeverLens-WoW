import test from 'node:test'
import assert from 'node:assert/strict'
import { roster } from '../src/analysis.ts'
import { guideFor } from '../src/guidebook.ts'
import {
  adviceFor, carriersOf, causeOf, firstLoss, isSacrifice, movementEvidence, reviewFight, tallyText,
} from '../src/reviewRules.ts'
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
/** A failed pull of `size` members. Each letter is a death by an ability of its own, at `times`
 * or nine seconds after the one before, too far apart for a cluster. */
function deathsBy(letters: string, size = 2 * letters.length, times: number[] = []): Fight {
  const f = data(0, [...letters].flatMap((letter, i) => {
    const t = times[i] ?? 9 * (i + 1)
    const by = hit(t - 0.1, letter.charCodeAt(0), 'p' + i)
    return [letter === 'M' ? { ...by, spellId: undefined, spell: '近战攻击' } : by, died(t, 'p' + i)]
  }))
  const team = Array.from({ length: size }, (_, i): Actor => ({
    id: 'p' + i, name: 'p' + i, kind: 'player', samples: [],
  }))
  return { ...f, duration: 600, actors: [...f.actors.slice(0, 2), ...team] }
}
// The addon goes by the same rule. Its suite holds the same six lines (tests/addon/run.py).
test('首轮减员没有共同技能时看半数倒下前的全部阵亡：至少 3 次、占四成、单独最多', () => {
  const told = (f: Fight) => {
    const { tally } = review(f).cause!
    return tally && [tally.hits[0].spell, tally.hits.length, tally.deaths]
  }
  const spell = (letter: string) => 'Test ' + letter.charCodeAt(0)
  assert.deepEqual(told(deathsBy('AAABC')), [spell('A'), 3, 5])
  assert.equal(told(deathsBy('AABB')), undefined)
  assert.equal(told(deathsBy('AAB')), undefined)
  assert.equal(told(deathsBy('AAABBB')), undefined)
  assert.equal(told(deathsBy('AAABCDEF')), undefined)
  assert.deepEqual(told(deathsBy('AAAABBBCCC')), [spell('A'), 4, 10])

  // What comes after half of the group is down belongs to the end of the wipe.
  assert.deepEqual(told(deathsBy('BACAABBBB', 10)), [spell('A'), 3, 5])
  // One member who fell three times to it counts three times, as in the list of deaths.
  const again = deathsBy('AAABC')
  const same = { ...again, events: again.events.map((e) => ['p1', 'p2'].includes(e.dst) ? { ...e, dst: 'p0' } : e) }
  assert.deepEqual(told(same), [spell('A'), 3, 5])
})
test('半数倒下前的致死技能只在首轮减员说不出时才用，说法分半数和全场，优先回看跟着它走', () => {
  // The first two fell together and shared nothing.
  const f = deathsBy('BCAAA', 10, [10, 11, 40, 60, 80])
  const { cause, lead } = review(f)
  assert.deepEqual([cause!.cluster.length, cause!.common.length], [2, 0])
  assert.equal(lead!.event.t, 40)
  assert.equal(tallyText(cause!.tally!, false), '半数倒下前 5 次阵亡，3 次死于')
  assert.equal(tallyText(cause!.tally!, true), '5 deaths before half the group was down, 3 to')
  const survived = review(deathsBy('BCAAA', 20, [10, 11, 40, 60, 80])).cause!
  assert.equal(tallyText(survived.tally!, false), '全场 5 次阵亡，3 次死于')
  assert.equal(tallyText(survived.tally!, true), '5 deaths in all, 3 to')
  assert.deepEqual(causeOf(cause), { hits: cause!.tally!.hits, count: 3, of: 5, tally: cause!.tally })

  // A first cluster with something in common stands for the wipe, whatever killed more later on.
  const clear = review(deathsBy('BBAAA', 10, [10, 11, 40, 60, 80])).cause!
  assert.deepEqual([clear.common.length, clear.tally], [2, undefined])
  assert.deepEqual(causeOf(clear), { hits: clear.common, count: 2, of: 2 })
  assert.equal(causeOf(review(deathsBy('BCA', 10, [10, 11, 40])).cause), undefined)
})
// These two are the addon's as well (tests/addon/spec-pull.lua), so that both name the same cause.
test('最先倒下的人里近战和技能一样算，插件的测试里是同样的几行', () => {
  const cases: [string, number, number?, string?][] = [
    ['MMM', 20, 3, '近战攻击'], ['MAMABM', 40, 3, '近战攻击'], ['MAA', 10, 2, 'Test 65'],
    ['MMAAAB', 20, 3, 'Test 65'], ['MMAA', 20], ['MA', 10],
  ]
  for (const [letters, size, count, name] of cases) {
    const { cause } = review(deathsBy(letters, size, [...letters].map((_, i) => 10 + i)))
    const told = causeOf(cause)
    assert.deepEqual([cause!.cluster.length, cause!.tally], [letters.length, undefined], letters)
    assert.deepEqual([told?.count, told?.hits[0].spell], [count, name], letters)
  }
})
test('战复以后又倒下的人，再次倒下时才算进半数，插件算出的死因相同', () => {
  const who = [1, 1, 2, 3, 4, 5, 1, 6, 7]
  const f = deathsBy('AABMCMAAA', 10)
  const events = f.events.map((e) => ({ ...e, dst: 'p' + who[Number(e.dst.slice(1))] }))
  const raised = [12, 24].map((t) => log(t, 'resurrect', 20484, 'p9', 'p1'))
  const { cause } = review({ ...f, events: [...events, ...raised].sort((a, b) => a.t - b.t) })
  assert.equal(cause!.cluster.length, 0)
  assert.equal(tallyText(cause!.tally!, false), '半数倒下前 7 次阵亡，3 次死于')
  assert.equal(cause!.tally!.hits[0].spell, 'Test 65')
})
test('神圣干涉是主动牺牲：留在减员过程里，不算首次阵亡、集中减员，也不是优先回看', () => {
  // The paladin is source and target of it. So is the victim of several boss mechanics.
  const give = (t: number, who: string, spellId = 19752) => [
    { ...log(t, 'damage', spellId, who, who), amount: undefined, extra: '即死' },
    died(t + 0.05, who),
  ]
  const fall = (t: number, who: string) => [hit(t, 1, who), died(t + 0.1, who)]
  const f = data(0, [...give(20, 'a'), ...fall(24, 'b'), ...fall(27, 'c')])
  const r = review(f)
  assert.deepEqual(r.packets.map(isSacrifice), [true, false, false])
  assert.equal(r.cause!.first.death.dst, 'b')
  assert.deepEqual(r.cause!.cluster.map((d) => d.death.dst), ['b', 'c'])
  assert.equal(r.cause!.common.length, 2)
  assert.equal(r.lead!.event.dst, 'b')
  assert.deepEqual(r.issues.map((i) => i.given), [true, undefined, undefined])
  assert.equal(firstLoss(f, roster(f, true))!.dst, 'b')

  // Without the spell in the list it is a death like any other.
  const forced = review(data(0, [...give(20, 'a', 1258971), ...fall(24, 'b'), ...fall(27, 'c')]))
  assert.equal(forced.cause!.first.death.dst, 'a')
  assert.equal(forced.cause!.cluster.length, 3)
  // Alone it is no wipe that the review could explain, and nothing to look at first.
  const alone = data(0, give(20, 'a'))
  assert.deepEqual([review(alone).cause, review(alone).lead], [undefined, undefined])
  assert.equal(firstLoss(alone, roster(alone, true))!.dst, 'a')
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

test('萨亚德的折磨：爆炸谢幕按印记找到被点名的人，只算炸到的队友；水池至少踩两跳', () => {
  const blast = 1292406, pool = 1292412
  const f = data(3485, [
    // Both bosses mark at the same moment. Each burst belongs to the mark of its own boss.
    log(10, 'debuff', 1292397, 'boss', 'a'),
    log(10, 'debuff', 1292407, 'add', 'b'),
    hit(16.01, blast, 'a'),
    hit(16.01, blast, 'c'),
    hit(16.02, blast, 'b', 'add'),
    { ...log(16.02, 'miss', blast, 'add', 'd'), extra: '抵抗' },
    // The pool opens under them: one tick on the way out, then somebody stays in.
    hit(16.3, pool, 'a', ''),
    hit(16.4, pool, 'c', ''),
    hit(17.4, pool, 'c', ''),
    hit(18.4, pool, 'c', ''),
    // The mark of somebody who stands alone.
    log(40, 'debuff', 1292397, 'boss', 'd'),
    hit(46, blast, 'd'),
  ])
  const { issues } = review(f)
  assert.deepEqual(
    issues.map((i) => [i.kind, i.event.spellId, i.focus, i.affected, i.hits.length]),
    [
      ['spread', blast, 'a', ['c'], 1],
      ['position', pool, 'c', ['c'], 3],
    ],
  )
  assert.deepEqual(issues[0].evidence.map((e) => e.t), [10, 16.01])
  assert.deepEqual(carriersOf({ ...issues[0], focus: undefined }, roster(f, true)), ['a'])
  const cards = guideFor(3485)!.mechanics!
  assert.equal(adviceFor(issues[0], f, false), cards.find((m) => m.ids?.includes(blast))!.how[0])
  assert.equal(adviceFor(issues[1], f, true), cards.find((m) => m.ids?.includes(pool))!.how[1])
})

test('不稳定的紫水晶在日志里没有来源，连踩两跳才算；别的遭遇里不算', () => {
  const crystal = 1306262
  const events = [hit(20, crystal, 'a', ''), hit(30, crystal, 'b', ''), hit(31, crystal, 'b', '')]
  assert.deepEqual(
    review(data(3484, events)).issues.map((i) => [i.kind, i.focus, i.hits.length]),
    [['position', 'b', 2]],
  )
  assert.deepEqual(review(data(3483, events)).issues, [])
})

test('苍穹之怒三个印记同时炸：只列没被点名却被炸到的人，算一次', () => {
  const mark = 1250387, burst = 1250396
  const marks = ['a', 'b', 'c'].map((who) => log(50, 'debuff', mark, 'boss', who))
  const own = ['a', 'b', 'c'].map((who) => hit(56, burst, who))
  assert.deepEqual(review(data(3337, [...marks, ...own])).issues, [])
  const { issues } = review(data(3337, [...marks, ...own, hit(56.01, burst, 'd'), hit(56.8, burst, 'e')]))
  assert.deepEqual(issues.map((i) => [i.kind, i.focus, i.affected]), [['raid', undefined, ['d', 'e']]])
  assert.deepEqual(issues[0].evidence.filter((e) => e.kind === 'debuff').length, 3)
})

test('势不可挡刚上身的两跳来不及躲，之后每 3 秒一跳合成一次；自己那份不算', () => {
  const power = 1293537
  const { issues } = review(
    data(3483, [
      log(10, 'debuff', power, 'a', 'a'),
      hit(10, power, 'a', 'a'),
      hit(10, power, 'b', 'a'),
      hit(13, power, 'b', 'a'),
      hit(16, power, 'b', 'a'),
      hit(16, power, 'a', 'a'),
      hit(19.01, power, 'c', 'a'),
      hit(40, power, 'b', 'a'),
    ]),
  )
  assert.deepEqual(
    issues.map((i) => [i.kind, i.focus, i.hits.map((h) => h.t), i.affected]),
    [
      ['spread', 'a', [16, 19.01], ['b', 'c']],
      ['spread', 'a', [40], ['b']],
    ],
  )
})

test('正面锥形技能只在同一下打到坦克以外的人时算一次，狂暴巨浪连着来算一次', () => {
  for (const [encounter, cone] of [[3337, 1250494], [3484, 1322304]]) {
    const { issues } = review(
      data(encounter, [hit(10, cone, 'a'), hit(20, cone, 'a'), hit(20.05, cone, 'b')]),
    )
    assert.deepEqual(issues.map((i) => [i.kind, i.event.t, i.affected]), [['raid', 20, ['a', 'b']]])
  }
  const swell = 1293604
  const waves = [30, 32, 34].flatMap((t) => ['a', 'b', 'c'].map((who) => hit(t, swell, who)))
  const { issues } = review(data(3483, waves))
  assert.deepEqual(issues.map((i) => [i.kind, i.affected.length, i.hits.length]), [['raid', 3, 9]])
})

test('盘绕的绞架没有伤害记录：施法成功就是追上了，证据里带着那次凝视', () => {
  const f = data(3489, [
    log(5, 'debuff', 1308207, 'add', 'b'),
    log(10, 'debuff', 1308207, 'add', 'a'),
    log(15, 'start', 1308194, 'add'),
    log(19, 'cast', 1308194, 'add', 'a'),
  ])
  const { issues } = review(f)
  assert.deepEqual(issues.map((i) => [i.kind, i.focus]), [['position', 'a']])
  assert.deepEqual(issues[0].evidence.map((e) => [e.t, e.dst]), [[10, 'a'], [19, 'a']])
  assert.match(adviceFor(issues[0], f, false), /转火打网/)
})
