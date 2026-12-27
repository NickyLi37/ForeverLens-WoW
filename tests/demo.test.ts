import test from 'node:test'
import assert from 'node:assert/strict'
import { exampleBattle } from '../demo.mjs'
import { parseLog } from '../src/parser.ts'
import { roster } from '../src/analysis.ts'
import { crowds } from '../src/crowds.ts'
import { manaReport } from '../src/mana.ts'
import { manaSeries } from '../src/manaCurve.ts'
import { fightPhases } from '../src/phases.ts'
import { reviewFight } from '../src/reviewRules.ts'
import { sonyaReport } from '../src/sonya.ts'

const demo = parseLog(exampleBattle(), 'demo.txt')
const [wipe, kill] = demo.fights.filter((f) => f.encounter === 3490)
const deaths = (f: typeof wipe) => f.events.filter((e) => e.kind === 'death' && e.dst.startsWith('Player-'))

test('演示日志没有格式问题，最后一场是首领击杀', () => {
  assert.deepEqual(demo.warnings, [])
  assert.equal(demo.fights.length, 18)
  assert.equal(demo.fights.at(-1)!.result, 'kill')
})
test('演示里索尼娅的灭团和击杀都经过三次天黑和复仇化身', () => {
  assert.deepEqual([wipe.result, kill.result], ['wipe', 'kill'])
  for (const f of [wipe, kill]) {
    const spans = fightPhases(f)!.spans.map((s) => s.index)
    assert.deepEqual(spans, [0, 1, 2, 1, 2, 1, 2, 3])
    const { fans, multi, volleys, phase } = sonyaReport(f)!
    assert.equal(fans.length, 4)
    assert.ok(multi.length)
    assert.equal(volleys.length, 3)
    assert.ok(volleys.every((v) => v.complete && v.marks.every((m) => m.move!.yards > 8)))
    const { observed, spirits, stuns, covered, loss, protections } = phase!
    assert.equal(observed, false)
    assert.ok(spirits.length >= 5 && stuns.length >= 4 && covered > 15 && loss > 0)
    const gaps = spirits.slice(1).map((s, i) => Math.round((s.first - spirits[i].first) * 10) / 10)
    assert.deepEqual(new Set(gaps), new Set([5]))
    assert.deepEqual(new Set(protections.map((w) => w.stone)), new Set([true, false]))
    assert.ok(protections.every((w) => w.immunes.length && !w.hits.length))
  }
})
test('索尼娅的演示灭团从不换坦开始，击杀时没有人阵亡', () => {
  const { repeated, volleys, phase } = sonyaReport(wipe)!
  assert.equal(repeated.length, 1)
  assert.ok(volleys.some((v) => v.others.length))
  assert.ok(phase!.controls.some((c) => !c.success))
  // One every five seconds until the wipe.
  assert.equal(phase!.spirits.length, 9)
  const [first, second] = phase!.recaps
  assert.deepEqual([first.armorBoss.length, first.orbHits.length], [2, 3])
  assert.equal(first.debuff!.at, phase!.windows[0].at)
  assert.deepEqual(phase!.windows[0].taunts, [])
  assert.ok(second.both && second.defensives.length)
  assert.equal(deaths(wipe).length, 11)
  assert.deepEqual(
    crowds(deaths(wipe), wipe.duration, 690).map((g) => g.length),
    [1, 1, 9],
  )

  const won = sonyaReport(kill)!.phase!
  assert.ok(won.dead && won.windows[0].taunts.length)
  assert.deepEqual([won.recaps, deaths(kill)], [[], []])
})
test('演示里被定身的成员留在原地，冰箱和石化里的不出手', () => {
  let holds = 0
  for (const f of [wipe, kill])
    for (const on of f.events) {
      if (![1305350, 11958, 17624].includes(on.spellId!) || !/buff$/.test(on.kind)) continue
      const ends = (e: typeof on) =>
        e.kind === 'death' || (e.kind === 'remove' && e.spellId === on.spellId)
      const off = f.events.find((e) => e.dst === on.dst && e.t > on.t && ends(e))!
      const { samples } = f.actors.find((a) => a.id === on.dst)!
      const spots = samples.filter((s) => s.t > on.t && s.t < off.t).map((s) => s.x + ' ' + s.y)
      assert.ok(new Set(spots).size < 2, on.spell + ' ' + on.t)
      const acts = f.events.filter((e) => e.src === on.dst && e.t > on.t + 0.1 && e.t < off.t)
      if (on.spellId !== 1305350) assert.deepEqual(acts, [])
      holds++
    }
  assert.equal(holds, 8)
})
test('演示里定身时挨的弹幕先列为需核实，阵亡的成员在复活前不再有动作', () => {
  const held = reviewFight(wipe, roster(wipe, false)).issues.filter((i) => i.held)
  assert.deepEqual(new Set(held.map((i) => i.event.spellId)), new Set([1305053, 1305343]))
  for (const f of [wipe, kill]) {
    const down = new Set<string>()
    for (const e of f.events) {
      if (e.kind === 'resurrect') down.delete(e.dst)
      assert.ok(!down.has(e.src) && !down.has(e.dst), e.kind + ' ' + e.t)
      if (e.kind === 'death') down.add(e.dst)
    }
  }
})
test('演示的蓝量采样跟着日志里的回蓝走：大额回蓝看得见，溢出时蓝条是满的', () => {
  let steps = 0
  for (const f of demo.fights)
    for (const { actor, sources, amount, observed } of manaReport(f).members) {
      const { points } = manaSeries(f, actor)
      for (const gain of sources.flatMap((s) => s.events)) {
        const before = points.filter((p) => p.t < gain.t).at(-1)
        const after = points.find((p) => p.t >= gain.t)
        if (!before || !after) continue
        // Up to two seconds may lie between the full bar and the next snapshot.
        if (gain.waste) assert.ok(after.power > after.cap * 0.8, actor.name + ' ' + gain.t)
        if (gain.amount < 500) continue
        assert.ok(after.power - before.power > gain.amount * 0.7, actor.name + ' ' + gain.t)
        steps++
      }
      assert.ok(observed!.total! >= amount && observed!.rest! >= 0)
    }
  assert.equal(steps, 36)
})
