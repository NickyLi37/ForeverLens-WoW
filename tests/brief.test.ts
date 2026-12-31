import test from 'node:test'
import assert from 'node:assert/strict'
import { exampleBattle } from '../demo.mjs'
import { clock, dayOne } from '../src/analysis.ts'
import { briefData } from '../src/brief.ts'
import { catalog } from '../src/catalog.ts'
import { clusterTime } from '../src/conclusion.ts'
import { addEncounterNames, preferences, setFightLocale } from '../src/locale.ts'
import { strays, type Fight, type LogEvent } from '../src/model.ts'
import { parseLog } from '../src/parser.ts'

const demo = parseLog(exampleBattle(), 'demo.txt').fights
const [wipe, kill] = demo.filter((f) => f.encounter === 3490)
const quick = (f: Fight, en = false) => briefData(f, [f], en, false, true, false)
const isDeath = (e: LogEvent) => e.kind === 'death' && e.dst.startsWith('Player-')
const barrage = wipe.events.find((e) => e.kind === 'damage' && e.spell === '暗影弹幕')!
/** The wipe with the barrage as the last hit of the first deaths from 181 s on. */
function struck(count: number) {
  const events = [...wipe.events]
  for (const death of events.filter((e) => isDeath(e) && e.t > 181).slice(0, count)) {
    const hit = events
      .slice(0, events.indexOf(death))
      .filter((e) => e.kind === 'damage' && e.dst === death.dst)
      .at(-1)!
    events[events.indexOf(hit)] = { ...hit, spell: barrage.spell, spellId: barrage.spellId }
  }
  return { ...wipe, events }
}

test('没有主人的宠物在团队统计里单列一行，加上各成员正好是总数', () => {
  const pet = { kind: 'pet' as const, samples: [] }
  const work = { t: 5, src: 'Pet-1', dst: 'boss', spell: '撕咬', damage: strays, amount: 700 }
  const f: Fight = {
    ...wipe,
    actors: [...wipe.actors, { ...pet, id: 'Pet-1', name: '小爪子', owner: strays }, { ...pet, id: strays, name: '未归属宠物' }],
    events: [...wipe.events, { ...work, kind: 'damage' }],
  }
  const sum = ({ team, others, totals }: ReturnType<typeof quick>) =>
    team.reduce((n, x) => n + x.values.damage, others?.values.damage ?? 0) - totals.damage
  assert.deepEqual([quick(wipe).others, sum(quick(wipe))], [undefined, 0])
  assert.deepEqual([quick(f).others, sum(quick(f))],
    [{ name: '未归属宠物', values: { damage: 700, heal: 0, taken: 0 } }, 0])
  assert.equal(quick(f, true).others!.name, 'Unattributed pets')
})

test('团灭经过从第一波集中减员说起：时段、人数、共同的最后一击，此前的阵亡另算', () => {
  const { verdict, deaths, deathCount } = quick(wipe)
  assert.deepEqual([clock(verdict!.from), clock(verdict!.to), verdict!.count], ['03:01', '03:08', 4])
  assert.deepEqual([verdict!.before, clock(verdict!.earliest), verdict!.lone], [1, '01:22', false])
  assert.deepEqual([verdict!.killer!.spell, verdict!.killer!.count], ['近战攻击', 4])
  // The rows below it are the same deaths, each with the hit that killed.
  assert.equal(deathCount, 11)
  assert.deepEqual(deaths.map((d) => !!d.first), [false, true, true, true, true, ...Array(6).fill(false)])
  assert.deepEqual(deaths.map((d) => d.hit?.amount), [
    undefined, 720, 399, 1580, 1810, ...Array(6).fill(undefined),
  ])
})

test('对策只针对那一击，不针对某个队员；没有共同的最后一击时不给', () => {
  const { verdict } = quick(struck(3))
  assert.deepEqual([verdict!.killer!.spell, verdict!.killer!.count], ['暗影弹幕', 3])
  assert.match(verdict!.advice!, /^全团在外圈标记处集合引她/)
  assert.match(quick(struck(3), true).verdict!.advice!, /^Stack on an outer-ring marker/)
  const mixed = quick(struck(2)).verdict!
  assert.deepEqual([mixed.count, mixed.killer, mixed.advice], [4, undefined, undefined])
})

test('首轮减员没有共同技能时，结论写半数倒下前死得最多的技能，并带上它的应对办法', () => {
  // Of ten members the fifth lay dead at 189.4 s, in the sixth death. Each blow is one hit more.
  const felled = (...blows: (string | undefined)[]) => {
    const falls = wipe.events.filter(isDeath)
    const events = wipe.events.flatMap((e) => {
      const blow = isDeath(e) && blows[falls.indexOf(e)]
      if (!blow) return [e]
      const spellId = blow === barrage.spell ? barrage.spellId : 900 + blow.length
      return [{ ...barrage, t: e.t - 0.01, dst: e.dst, spell: blow, spellId }, e]
    })
    return quick({ ...wipe, events }).verdict!
  }
  const { spell } = barrage
  const none = felled(spell, spell, '一', '二二', '三三三')
  assert.deepEqual([none.count, none.killer, none.tally, none.advice], [4, undefined, undefined, undefined])
  const told = felled(spell, spell, '一', '二二', '三三三', spell)
  assert.deepEqual([told.count, told.before, told.killer!.spell, told.killer!.count], [4, 1, spell, 3])
  assert.equal(told.tally, '半数倒下前 6 次阵亡，3 次死于')
  assert.match(told.advice!, /^全团在外圈标记处集合引她/)
  // The seventh death came when half of them lay dead already.
  assert.equal(felled(spell, spell, '一', '二二', '三三三', undefined, spell).tally, undefined)
})

test('此前阵亡数的是人：复活后又倒下的只算一个，主动牺牲的不算', () => {
  const [first, ...wave] = wipe.events.filter(isDeath)
  const falls = (...more: LogEvent[]) =>
    quick({ ...wipe, events: [...wipe.events, ...more].sort((a, b) => a.t - b.t) }).verdict!
  assert.deepEqual([falls().before, clock(falls().earliest)], [1, '01:22'])
  assert.equal(falls({ ...first, t: 120 }).before, 1)
  const other = { ...wave[0], t: 100 }
  assert.equal(falls({ ...first, t: 120 }, other).before, 2)
  // Divine Intervention: the log names the paladin as source and target.
  const gift: LogEvent = {
    t: 60, kind: 'damage', src: other.dst, dst: other.dst, spell: '神圣干涉', spellId: 19752, extra: '即死',
  }
  const given = quick({ ...wipe, events: [...wipe.events, gift, { ...other, t: 60.01 }].sort((a, b) => a.t - b.t) })
  assert.deepEqual([given.verdict!.before, clock(given.verdict!.earliest)], [1, '01:22'])
  assert.deepEqual([given.deathCount, given.deaths[0].given, given.deaths[1].given], [12, true, undefined])
})

test('倒于近战时写明首领何时起攻击第一个倒下的人，英文版不夹中文', (t) => {
  assert.equal(
    quick(wipe).verdict!.advice,
    '索尼娅·暗影之谷 01:43 起攻击 队员 03，此前攻击 队员 04。阵亡时身上还有「暗影打击」。',
  )
  addEncounterNames(catalog)
  preferences('en', false)
  setFightLocale(wipe)
  t.after(() => {
    preferences('zh-CN', false)
    setFightLocale()
  })
  assert.equal(
    quick(wipe, true).verdict!.advice,
    'Sonya Darkhallow had been on Player 03 since 01:43, on Player 04 before that. ' +
      'Player 03 still carried Shadow Strike.',
  )
})

test('阵亡零散的团灭说第一次阵亡，击杀和没有阵亡的团灭没有结论', () => {
  const lone = demo.find((f) => f.encounter === 1084 && f.result === 'wipe')!
  const { verdict, deaths } = quick(lone)
  assert.deepEqual([verdict!.lone, verdict!.count, verdict!.before], [true, 1, 0])
  assert.deepEqual([verdict!.killer!.spell, verdict!.killer!.count], ['演示·裂地', 1])
  assert.deepEqual([deaths.length, deaths[0].hit!.amount], [1, 3500])
  const spared = { ...lone, events: lone.events.filter((e) => !isDeath(e)) }
  assert.deepEqual([quick(spared).verdict, quick(spared).deathCount], [undefined, 0])
  const won = quick({ ...wipe, result: 'kill' })
  assert.deepEqual([won.verdict, won.deathCount, won.deaths.some((d) => d.first)], [undefined, 11, false])
})

test('和上一次比较的集中减员时间就是那一次结论里的时间，阵亡零散时没有', () => {
  assert.equal(clusterTime(wipe), quick(wipe).verdict!.from)
  assert.equal(clusterTime(demo.find((f) => f.encounter === 1084 && f.result === 'wipe')!), undefined)
})

test('机制线索按技能合并：先列致死的，再列命中人数多的，被控住的人不算', () => {
  const rows = (f: Fight) => quick(f).signals.map((s) => [s.kind, s.spell, s.people, s.times, s.amount])
  assert.deepEqual(rows(kill), [
    ['position', '暗影弹幕', 2, 2, 3900],
    ['raid', '刀扇', 2, 1, 1640],
    ['position', '暗影之池', 1, 1, 480],
  ])
  // Five were hit, two of them while they could not move.
  const row = (f: Fight) => quick(f).signals.findIndex((s) => s.spell === '暗影弹幕')
  assert.equal(quick(wipe).signals[row(wipe)].people, 3)
  assert.deepEqual([row(wipe), row(struck(3))], [1, 0])
  assert.match(quick(kill).signals[0].advice, /^全团在外圈标记处集合引她/)
})

test('速览的战斗列表写日期和时分，去名战报写第几天', () => {
  assert.match(quick(wipe).fights[0].attempt, /^\d\d-\d\d \d\d:\d\d$/)
  const day = new Date(dayOne + 86400000).toISOString().slice(0, 10)
  const nameless = { ...wipe, started: day + wipe.started.slice(10) }
  assert.match(quick(nameless).fights[0].attempt, /^第 2 天 \d\d:\d\d$/)
})
