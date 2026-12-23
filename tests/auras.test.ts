import { test } from 'node:test'
import assert from 'node:assert/strict'
import { raidLog } from './fixture.ts'
import { parseLog } from '../src/parser.ts'
import { roster } from '../src/analysis.ts'
import { activeAt, campingAura, effectsFor, intervalsByMember, spansFor, stackAt } from '../src/auras.ts'
import { abilityMatch, isMelee } from '../src/abilityNames.ts'
import { analyze, auraOrigin, defaults } from '../src/insights.ts'
import { teamSupplies } from '../src/supplies.ts'

const log = raidLog()
const first = log.split('\r\n').find((l) => l.includes('SPELL_AURA_APPLIED,'))!
const up = first.replace('53.5108', '53.7008').replace('APPLIED', 'APPLIED_DOSE') + ',4'
const down = first.replace('53.5108', '53.9508').replace('APPLIED', 'REMOVED_DOSE') + ',2'
const f = parseLog(log.replace(first, [first, up, down].join('\r\n')), 'private.txt').fights[0]
const r = roster(f, true)

test('实装与降层形成同一条光环区间，回放按当前时刻取层数，移除瞬间不再生效', () => {
  const spans = spansFor(f)
  assert.equal(spans, spansFor(f))
  assert.equal(spans.length, 1)
  const [s] = spans
  assert.equal(s.aura, 'debuff')
  assert.equal(s.first, 8.51)
  assert.equal(s.last, 9.21)
  assert.equal(s.updates, 2)
  assert.equal(s.stacks, 4)
  assert.equal(s.missingStart || s.missingEnd, false)
  assert.deepEqual(
    [8.509, 8.51, 8.7, 8.949, 8.95, 9.209, 9.21].map((t) => stackAt(s, t)),
    [0, 1, 4, 4, 2, 2, 0],
  )
  assert.equal(f.events.filter((e) => e.stackDown).length, 1)
  assert.equal(activeAt(spans, 8.75)[0], s)
  assert.equal(activeAt(spans, 9.21).length, 0)
})

test('按光环编号、来源、匿名成员和首领精确过滤，未覆盖者单独列出', () => {
  const [g] = effectsFor(f, r, 'team', '腐蚀 #90003 模拟首领')
  assert.equal(g.targets.size, 1)
  assert.equal(g.estimated, false)
  assert.equal(g.stacks, 4)
  const dst = g.periods[0].begin.dst
  assert.equal(effectsFor(f, r, 'boss', '').length, 0)
  assert.equal(effectsFor(f, r, dst, '#9000').length, 0)
  assert.equal(effectsFor(f, r, dst, r.name(dst)).length, 1)
  assert.equal(effectsFor(f, r, 'all', '队员20').length, 0)
  assert.equal(effectsFor(f, roster(f, false), 'all', '队员20').length, 1)
  const rows = intervalsByMember(g, r, true)
  assert.equal(rows.length, 20)
  assert.equal(rows[0].id, dst)
  assert.ok(Math.abs(rows[0].uptime - 0.7) < 0.0001)
  assert.equal(
    rows.slice(1).every((s) => !s.periods.length && s.uptime === 0),
    true,
  )
})

test('多来源重叠取并集，光环残缺不编造具体层数', () => {
  const orig = spansFor(f)[0]
  const duplicated = {
    ...f,
    events: [
      ...f.events,
      { ...orig.begin, src: r.team[2].id, t: 8.65 },
      { ...orig.finish!, src: r.team[2].id, t: 10.5 },
    ].sort((a, b) => a.t - b.t),
  }
  const [group] = effectsFor(duplicated, r, 'team', '')
  assert.equal(group.sources.size, 2)
  assert.equal(group.periods.length, 2)
  assert.ok(Math.abs(group.longest - 1.99) < 0.0001)
  assert.equal(intervalsByMember(group, r, false)[0].uptime, group.longest)
  const [partial] = spansFor({ ...f, events: [orig.finish!] })
  assert.equal(partial.missingStart, true)
  assert.equal(stackAt(partial, 1), 0)
  const [dose] = spansFor({ ...f, events: f.events.filter((e) => e.stackDown) })
  assert.equal(dose.missingStart, true)
  assert.equal(dose.missingEnd, true)
  assert.equal(stackAt(dose, 8.9), 0)
  assert.equal(stackAt(dose, 9), 2)
})

test('近战无编号也可通过 Melee、6603 和中文搜索，打断驱散同时匹配目标法术编号', () => {
  const hit = f.events.find((e) => e.spell === '近战攻击')!
  assert.ok(hit)
  for (const q of ['melee', 'Melee', '#6603', '6603', '近战', 'swing', 'auto attack'])
    assert.ok(abilityMatch(hit, q), q)
  for (const q of ['#660', '66', '66030']) assert.equal(abilityMatch(hit, q), false)
  assert.ok(isMelee(6603, '') && isMelee(undefined, 'SWING_DAMAGE_LANDED'))
  assert.equal(isMelee(123, 'Melee'), false)
  for (const row of f.events.filter((e) => ['dispel', 'interrupt'].includes(e.kind))) {
    assert.ok(abilityMatch(row, '#' + row.spellId))
    assert.ok(abilityMatch(row, '#' + row.extraId))
    assert.equal(abilityMatch(row, '#9000'), false)
  }
})

test('合剂快照与战前证据在光环、专项和回放共用时段，不造施放，不跨移除或过期', () => {
  const direct = r.team[0].id
  const inferred = r.team[1].id
  const other = r.team[2].id
  const fixture = structuredClone(f)
  const group = roster(fixture, true)
  group.actors.get(direct)!.opening = [{ spell: 1293741, stacks: 1, caster: direct }]
  group.actors.get(inferred)!.flaskAtPull = {
    spell: 1293741,
    seen: -7196,
    until: 4,
    origin: 'aura',
    caster: inferred,
  }
  group.actors.get(other)!.flaskAtPull = {
    spell: 1293741,
    seen: -300,
    until: 100,
    origin: 'previous',
  }
  const flask = {
    src: direct,
    dst: direct,
    spellId: 1293741,
    spell: '自然侵攻合剂',
    aura: 'buff' as const,
  }
  fixture.events = [
    { ...flask, kind: 'buff', t: 1, extra: '刷新' },
    { src: '', dst: direct, spell: '', kind: 'death', t: 2 },
    { ...flask, kind: 'remove', t: 8 },
    { ...flask, kind: 'buff', t: 10 },
    { ...flask, kind: 'buff', t: 11, extra: '1 层', stackDown: true },
    { ...flask, kind: 'remove', t: 13 },
  ]
  const originals = structuredClone(fixture.events)
  for (const text of ['自然侵攻合剂', '自然轻功合剂', '#1293741', 'Natural Aggression']) {
    const all = effectsFor(fixture, group, 'team', text)
    assert.equal(all.length, 1)
    assert.equal(all[0].targets.size, 3)
    assert.equal(analyze(fixture, group, { ...defaults(fixture, 'aura'), text }).lines.length, 4)
  }
  const [effect] = effectsFor(fixture, group, 'team', '#1293741')
  const periods = effect.targets.get(direct)!
  assert.deepEqual(
    periods.map((s) => [s.first, s.last, s.updates]),
    [
      [0, 8, 1],
      [10, 13, 0],
    ],
  )
  assert.equal(auraOrigin(periods[0], false), '开战快照')
  assert.equal(auraOrigin(periods[1], true), '')
  assert.equal(periods[0].missingStart || periods[0].missingEnd, false)
  assert.equal(periods[0].finish, fixture.events[2])
  assert.equal(periods[1].begin, fixture.events[3])
  assert.equal(activeAt(periods, 3).length, 1)
  assert.equal(activeAt(periods, 8).length, 0)
  assert.equal(activeAt(periods, 10).length, 1)
  assert.equal(activeAt(periods, 13).length, 0)
  assert.match(auraOrigin(effect.targets.get(inferred)![0], false), /战前光环.*推定开场/)
  assert.match(auraOrigin(effect.targets.get(other)![0], true), /Prior snapshot.*Inferred/)
  assert.equal(activeAt(effect.targets.get(inferred)!, 4).length, 0)
  const windows = intervalsByMember(effect, group, false)
  for (const { actor, buffs, uses } of teamSupplies(fixture)) {
    const b = buffs.find((b) => b.id === 1293741)
    if (b) assert.equal(windows.find((row) => row.id === actor.id)!.uptime, b.duration)
    assert.equal(uses.length, 0)
  }
  assert.deepEqual(fixture.events, originals)
  assert.equal(analyze(fixture, group, defaults(fixture, 'casts')).lines.length, 0)
})

test('合剂切换关闭旧区间，仅有移除、外部来源或失败施放不能凭空添加开场合剂', () => {
  const fixture = structuredClone(f)
  const group = roster(fixture, true)
  const src = group.team[0].id,
    dst = group.team[1].id
  group.actors.get(src)!.opening = [{ spell: 1293741, stacks: 1 }]
  const flask = { src, dst, aura: 'buff' as const, spell: '自然侵攻合剂', spellId: 1293741 }
  fixture.events = [
    { ...flask, kind: 'remove', src: dst, t: 1 },
    { ...flask, kind: 'buff', t: 2 },
    { ...flask, kind: 'miss', src: dst, t: 3 },
    { ...flask, kind: 'buff', dst: src, spellId: 17628, spell: '超级能量合剂', t: 6 },
  ]
  assert.equal(effectsFor(fixture, group, dst, '合剂').length, 0)
  assert.deepEqual(
    activeAt(spansFor(fixture), 5).map((s) => s.begin.spellId),
    [1293741],
  )
  assert.deepEqual(
    activeAt(spansFor(fixture), 6).map((s) => s.begin.spellId),
    [17628],
  )
})

test('光环查询在移除点和生效点不产生零时长覆盖，同一编号的本地化名称可合并下钻', () => {
  const dst = r.team[0].id
  const aura = { src: dst, dst, aura: 'buff' as const, spellId: 1293741 }
  const sample = {
    ...f,
    events: [
      { ...aura, kind: 'buff' as const, spell: 'Flask of Natural Aggression', t: 2 },
      { ...aura, kind: 'remove' as const, spell: 'Flask of Natural Aggression', t: 5 },
      { ...aura, kind: 'buff' as const, spell: '自然侵攻合剂', t: 7 },
    ],
  }
  const query = { ...defaults(sample, 'aura'), ability: { name: '自然侵攻合剂', id: 1293741 } }
  assert.equal(analyze(sample, r, query).lines.length, 2)
  assert.equal(analyze(sample, r, { ...query, from: 5, to: 7 }).lines.length, 0)
  assert.equal(analyze(sample, r, { ...query, from: 2, to: 5 }).total.coverage, 3)
})

test('露营光环仍按原始持续时间记录，搜索不混入摆放技能或其他同名法术', () => {
  for (const id of [1229513, 1229519, 1229718, 1230098, 1230124, 1230164, 1230172, 1230587, 1230653])
    assert.equal(campingAura(id), true)
  for (const id of [undefined, 1308027, 1307229, 25894]) assert.equal(campingAura(id), false)
  const camp = parseLog(raidLog().replaceAll('90003', '1230587'), 'sample.txt').fights[0]
  const [row] = effectsFor(camp, roster(camp, true), 'all', '露营')
  assert.equal(row.id, 1230587)
  assert.equal(row.periods.length, 1)
})
