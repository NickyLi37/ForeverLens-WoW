import assert from 'node:assert/strict'
import test from 'node:test'
import { exampleBattle } from '../demo.mjs'
import {
  castFigures,
  castTimeline,
  deadTimes,
  fightCasts,
  within,
  type CastSpan,
} from '../src/castTimeline.ts'
import { roster } from '../src/analysis.ts'
import { snapshot } from '../src/attempts.ts'
import { castsDuring, deathRows, healingGaps, readCare } from '../src/healingGaps.ts'
import { pullStats } from '../src/night.ts'
import { parseLog } from '../src/parser.ts'
import { playerStats } from '../src/playerStats.ts'
import { teamProfile } from '../src/summary.ts'

const tank = 'Player-1-0001,"Tank-Realm",0x511,0'
const healer1 = 'Player-1-0002,"Priest-Realm",0x514,0'
const healer2 = 'Player-1-0003,"Paladin-Realm",0x514,0'
const dps = 'Player-1-0004,"Mage-Realm",0x514,0'
const boss = 'Creature-0-1-2-3-91000-0001,"Boss",0x10a48,0'
const none = '0000000000000000,nil,0x80000000,0'
const idOf = (unit: string) => unit.split(',')[0]

// The pull starts at second 10 of these logs.
function line(t: number, body: string) {
  const date = new Date(Date.UTC(2026, 11, 2, 8) + Math.round(t * 1000))
  return '12/2/2026 ' + date.toISOString().slice(11, 23) + '8  ' + body
}
function snap(id: string, hp: number, max = 5000) {
  return [id, '0000000000000000', hp, max, 0, 0, 0, 0, 0, 0, 0, 3000, 4000, 0, 1, 2, 0, 0, 60].join(',')
}
function encounter(...events: string[]) {
  return parseLog([
    line(0, 'COMBAT_LOG_VERSION,22,ADVANCED_LOG_ENABLED,1,BUILD_VERSION,1.60.1,PROJECT_ID,18'),
    line(0, 'ZONE_CHANGE,1,"Test",1'),
    line(10, 'ENCOUNTER_START,9001,"Boss",1,5,1'),
    ...events,
    line(30, 'ENCOUNTER_END,9001,"Boss",1,5,1,20000'),
  ].join('\n'), 'timeline.txt').fights[0]
}
const start = (t: number, who: string, id: number, spell: string) =>
  line(t, `SPELL_CAST_START,${who},${none},${id},"${spell}",2`)
const success = (t: number, who: string, to: string, id: number, spell: string) =>
  line(t, `SPELL_CAST_SUCCESS,${who},${to},${id},"${spell}",2`)
const failed = (t: number, who: string, id: number, spell: string, why: string) =>
  line(t, `SPELL_CAST_FAILED,${who},${none},${id},"${spell}",2,"${why}"`)
const heal = (t: number, who: string, to: string, id: number, spell: string, hp: number, amount: number, over = 0, tick = false) =>
  line(t, `${tick ? 'SPELL_PERIODIC_HEAL' : 'SPELL_HEAL'},${who},${to},${id},"${spell}",2,${snap(idOf(to), hp)},${amount},${amount},${over},0,nil`)
const hit = (t: number, to: string, hp: number, amount: number, spell = '顺劈', id = 999) =>
  line(t, `SPELL_DAMAGE,${boss},${to},${id},"${spell}",1,${snap(idOf(to), hp)},${amount},${amount},-1,1,0,0,0,nil,nil,nil,ST`)
const dies = (t: number, who: string) => line(t, `UNIT_DIED,${none},${who},0`)
const short = (s: CastSpan) => [s.spell, s.status, s.start, s.end]
const castsOf = (f: ReturnType<typeof encounter>, who: string) =>
  (fightCasts(f).units.get(idOf(who)) ?? []).map(short)

test('施法时间线配对读条与结算目标，保留取消的读条而忽略瞬发狂按', () => {
  const f = encounter(
    // Button-mashing failed cast with no SPELL_CAST_START -> ignored!
    failed(11, healer1, 2061, '快速治疗', '目标不在视野中'),
    // SPELL_CAST_START has an empty target, the healed one comes from SPELL_HEAL.
    start(12, healer1, 2060, '强效治疗术'),
    line(14.5, `SPELL_CAST_SUCCESS,${healer1},${none},2060,"强效治疗术",2,${snap('Player-1-0002', 3000)}`),
    heal(14.52, healer1, tank, 2060, '强效治疗术', 4200, 2400, 400),
    start(16, healer1, 2060, '强效治疗术'),
    failed(17.1, healer1, 2060, '强效治疗术', '已打断'),
    line(18, `SPELL_SUMMON,${healer1},Creature-0-1-2-3-7777-0001,"光明之泉",0x2114,0,724,"光明之泉",2`),
    success(22, healer1, tank, 17, '真言术：盾'),
  )
  assert.equal(f.events.filter((e) => e.kind === 'failed').length, 1)
  assert.equal(f.events.filter((e) => e.kind === 'summon').length, 1)

  const tl = castTimeline(f, 'Player-1-0002')
  assert.deepEqual(tl.spans.map((s) => s.status), ['cast', 'failed', 'summon', 'instant'])
  const [greaterHeal, cancelled] = tl.spans
  assert.equal(greaterHeal.dst, 'Player-1-0001')
  assert.deepEqual([greaterHeal.start, greaterHeal.end], [2, 4.5])
  assert.equal(greaterHeal.amount, 2000)
  assert.equal(greaterHeal.excess, 400)
  assert.deepEqual([cancelled.start, cancelled.end, cancelled.reason], [6, 7.1, '已打断'])
  const sum = castFigures(f, tl, 0, 12)
  assert.deepEqual([sum.done, sum.failed, sum.interrupted, sum.cut], [2, 1, 0, 0])
  // A summon event alone is not proof of another player cast or a cooldown.
  assert.equal(sum.pause.toFixed(1), '4.9')
})

test('黑暗符文自伤和回蓝分列，同一毫秒的自用物品去重而独立触发保留', () => {
  const rune = line(12, `SPELL_ENERGIZE,${healer1},${healer1},27869,"黑暗符文",32,972,100,0,4000`)
  const proc = line(16, `SPELL_ENERGIZE,${healer1},${healer1},450554,"刹那洞见",2,200,0,0,4000`)
  const f = encounter(
    line(12, `SPELL_CAST_SUCCESS,${healer1},${healer1},27869,"黑暗符文",32`),
    line(12, `SPELL_DAMAGE,${healer1},${healer1},27869,"黑暗符文",32,746,746,-1,32,0,0,0,nil,nil,nil,ST`),
    rune, rune, proc, proc,
  )
  const timeline = castTimeline(f, 'Player-1-0002')
  assert.deepEqual(timeline.spans.map(s => [s.status, s.amount]), [
    ['instant', 746], ['mana', 972], ['mana', 200], ['mana', 200],
  ])
  assert.equal(timeline.spans[1].excess, 100)
  const { done, gains, mana, waste } = castFigures(f, timeline, 0, 20)
  assert.deepEqual({ done, gains, mana, waste }, { done: 1, gains: 3, mana: 1372, waste: 100 })
})

test('读条中穿插瞬发仍能配对真实取消，空档不包含死亡时间', () => {
  const f = encounter(
    start(11, healer1, 2060, '强效治疗术'),
    success(11.2, healer1, healer1, 17531, '大蓝'),
    failed(12, healer1, 2060, '强效治疗术', '移动'),
    dies(16, healer1),
    line(24, `SPELL_RESURRECT,${healer2},${healer1},20484,"复生",8`),
  )
  const timeline = castTimeline(f, 'Player-1-0002')
  assert.deepEqual(short(timeline.spans[0]), ['强效治疗术', 'failed', 1, 2])
  assert.equal(timeline.spans[0].reason, '移动')
  assert.deepEqual(timeline.dead, [[6, 14]])
  // 4 seconds from the cancelled cast to the death, then 6 from the resurrection to the end.
  assert.equal(castFigures(f, timeline, 0, 14).pause, 4)
  assert.equal(castFigures(f, timeline, 0, 20).pause, 6)
})

test('自动射击不打断瞄准射击，不计入完成次数，也不吞掉真实的取消', () => {
  const f = encounter(
    start(12, dps, 20904, '瞄准射击'),
    start(12.6, dps, 75, '自动射击'),
    success(13.1, dps, boss, 75, '自动射击'),
    success(15, dps, boss, 20904, '瞄准射击'),
    start(16, tank, 20904, '瞄准射击'),
    start(16.4, tank, 75, '自动射击'),
    failed(17, tank, 20904, '瞄准射击', '移动'),
    success(17.2, tank, boss, 75, '自动射击'),
  )
  assert.deepEqual(castsOf(f, dps), [
    ['瞄准射击', 'cast', 2, 5],
    ['自动射击', 'auto', 3.1, 3.1],
  ])
  assert.deepEqual(castsOf(f, tank), [
    ['瞄准射击', 'failed', 6, 7],
    ['自动射击', 'auto', 7.2, 7.2],
  ])
  const hunter = castFigures(f, castTimeline(f, idOf(dps)), 0, 20)
  // From the aimed shot to the end, whatever the bow does by itself.
  assert.deepEqual([hunter.done, hunter.pause], [1, 15])
})

test('下一个读条先写入日志，或读条中连按同一键，施法仍算完成', () => {
  const f = encounter(
    start(12, healer1, 2060, '强效治疗术'),
    start(14.49, healer1, 2061, '快速治疗'),
    success(14.5, healer1, tank, 2060, '强效治疗术'),
    success(16, healer1, tank, 2061, '快速治疗'),
    start(18, tank, 2060, '强效治疗术'),
    failed(19, tank, 2060, '强效治疗术', '另一个动作正在进行中'),
    success(20.5, tank, tank, 2060, '强效治疗术'),
  )
  assert.deepEqual(castsOf(f, healer1), [
    ['强效治疗术', 'cast', 2, 4.5],
    ['快速治疗', 'cast', 4.49, 6],
  ])
  assert.deepEqual(castsOf(f, tank), [['强效治疗术', 'cast', 8, 10.5]])
  assert.equal(fightCasts(f).units.get(idOf(tank))![0].reason, undefined)
})

test('别人的取消不在日志里：只画通常的读条时长，不算取消', () => {
  const f = encounter(
    start(11, healer1, 2060, '强效治疗术'),
    success(13.5, healer1, tank, 2060, '强效治疗术'),
    // Given up at some time before the next cast, nobody knows when.
    start(14, healer1, 2060, '强效治疗术'),
    start(22, healer1, 2061, '快速治疗'),
    success(23.5, healer1, tank, 2061, '快速治疗'),
    // The recorder's own log would have named the reason.
    start(24, tank, 2061, '快速治疗'),
    start(24.6, tank, 2061, '快速治疗'),
    success(26.1, tank, tank, 2061, '快速治疗'),
  )
  assert.equal(f.recorder, idOf(tank))
  const other = castTimeline(f, idOf(healer1)), own = castTimeline(f, idOf(tank))
  assert.deepEqual(short(other.spans[1]), ['强效治疗术', 'cut', 4, 6.5])
  assert.deepEqual([other.timed, other.cancels, own.timed, own.cancels], [true, false, true, true])
  const figures = castFigures(f, other, 0, 20)
  assert.deepEqual([figures.done, figures.failed, figures.cut], [2, 0, 1])
  assert.deepEqual(short(own.spans[0]), ['快速治疗', 'failed', 14, 14.6])
})

test('施法算在它生效的那一段里，跨段的读条不算空档', () => {
  const f = encounter(
    start(12, healer1, 2060, '强效治疗术'),
    success(14.5, healer1, tank, 2060, '强效治疗术'),
    start(19, healer1, 2060, '强效治疗术'),
    success(21.5, healer1, tank, 2060, '强效治疗术'),
  )
  const timeline = castTimeline(f, idOf(healer1))
  const part = (from: number, to: number) => {
    const { done, pause } = castFigures(f, timeline, from, to)
    return [timeline.spans.filter((s) => within(s, from, to)).length, done, pause]
  }
  // The bar at the end of the first part lands in the second one.
  assert.deepEqual(part(0, 10), [1, 1, 4.5])
  assert.deepEqual(part(10, 20), [1, 1, 8.5])
  assert.deepEqual(part(5, 11), [0, 0, 4])
})

test('没有人的读条开始时说明时长未知，首领一侧单独判断', () => {
  const f = encounter(
    success(12, healer1, tank, 2061, '快速治疗'),
    start(13, boss, 500, '暗影箭雨'),
    success(15, boss, tank, 500, '暗影箭雨'),
  )
  const healer = castTimeline(f, idOf(healer1)), foe = castTimeline(f, idOf(boss))
  assert.deepEqual([healer.timed, healer.cancels, foe.timed], [false, false, true])
})

test('引导法术持续到最后一跳或光环结束，飞弹逐发合成一次', () => {
  const tick = (t: number, id: number, spell: string) =>
    line(t, `SPELL_DAMAGE,${dps},${boss},${id},"${spell}",16,${snap(idOf(boss), 4000)},100,100,-1,16,0,0,0,nil,nil,nil,ST`)
  const f = encounter(
    success(11, dps, none, 10187, '暴风雪'),
    ...[1, 2, 3, 4, 5, 6, 7, 8].map((n) => tick(11 + n, 10187, '暴风雪')),
    ...[0, 0.5, 1, 1.5, 2].flatMap((n) => [
      success(20 + n, dps, boss, 10274, '奥术飞弹'),
      tick(20.3 + n, 10274, '奥术飞弹'),
    ]),
    line(24, `SPELL_AURA_APPLIED,${healer1},${healer1},12051,"唤醒",64,BUFF`),
    success(24, healer1, healer1, 12051, '唤醒'),
    line(29.5, `SPELL_AURA_REMOVED,${healer1},${healer1},12051,"唤醒",64,BUFF`),
  )
  const mage = castTimeline(f, idOf(dps))
  assert.deepEqual(mage.spans.map(short), [
    ['暴风雪', 'channel', 1, 9],
    ['奥术飞弹', 'channel', 10, 12.3],
  ])
  assert.deepEqual(mage.spans.map((s) => s.amount), [800, 500])
  assert.deepEqual([castFigures(f, mage, 0, 12).done, castFigures(f, mage, 0, 12).pause], [2, 1])
  assert.deepEqual(castsOf(f, healer1), [['唤醒', 'channel', 14, 19.5]])
})

test('阵亡和战斗结束中断的读条不算取消，被打断的记下是谁', () => {
  const kick = (t: number) =>
    line(t, `SPELL_INTERRUPT,${boss},${healer1},800,"法术封锁",1,2060,"强效治疗术",2`)
  const f = encounter(
    start(11, healer1, 2060, '强效治疗术'),
    kick(12),
    // Some logs write the failure of an interrupted cast first.
    start(14, tank, 2060, '强效治疗术'),
    failed(15, tank, 2060, '强效治疗术', '已打断'),
    line(15.1, `SPELL_INTERRUPT,${boss},${tank},800,"法术封锁",1,2060,"强效治疗术",2`),
    start(16, healer2, 635, '圣光术'),
    dies(17, healer2),
    start(29, healer1, 2060, '强效治疗术'),
  )
  const cast = (who: string, at = 0) => fightCasts(f).units.get(idOf(who))![at]
  assert.deepEqual([...short(cast(healer1)), cast(healer1).by, cast(healer1).reason], [
    '强效治疗术', 'interrupted', 1, 2, idOf(boss), '法术封锁',
  ])
  assert.deepEqual(castsOf(f, tank), [['强效治疗术', 'interrupted', 4, 5.1]])
  assert.deepEqual([...short(cast(healer2)), cast(healer2).cause], ['圣光术', 'cut', 6, 7, 'died'])
  assert.deepEqual([...short(cast(healer1, 1)), cast(healer1, 1).cause], ['强效治疗术', 'cut', 19, 20, 'ended'])
  const { failed: cancels, interrupted, cut } = castFigures(f, castTimeline(f, idOf(healer1)), 0, 20)
  assert.deepEqual([cancels, interrupted, cut], [0, 1, 1])
})

test('持续治疗的跳数和护盾的吸收归到施放它的那一次，致死的一击记在首领技能上', () => {
  const f = encounter(
    success(11, healer1, tank, 139, '恢复'),
    success(12, healer1, dps, 139, '恢复'),
    heal(14, healer1, tank, 139, '恢复', 4000, 300, 0, true),
    heal(15, healer1, dps, 139, '恢复', 4000, 200, 50, true),
    heal(17, healer1, tank, 139, '恢复', 4300, 300, 0, true),
    success(18, healer1, tank, 17, '真言术：盾'),
    line(24, `SPELL_ABSORBED,${boss},${tank},999,"顺劈",1,${healer1},17,"真言术：盾",2,850,0,nil`),
    start(26, boss, 999, '顺劈'),
    success(27, boss, tank, 999, '顺劈'),
    hit(27.01, tank, 0, 4300),
    dies(27.02, tank),
  )
  const { units } = fightCasts(f)
  assert.deepEqual(units.get(idOf(healer1))!.map((s) => [s.spell, s.dst, s.amount, s.excess]), [
    ['恢复', idOf(tank), 600, undefined],
    ['恢复', idOf(dps), 150, 50],
    ['真言术：盾', idOf(tank), 850, undefined],
  ])
  assert.deepEqual(units.get(idOf(boss))![0].kills, [idOf(tank)])
  assert.equal(castFigures(f, castTimeline(f, idOf(healer1)), 0, 20).shield, 850)
})

test('同一次施法的伤害和治疗不相加：吸血记伤害，群体治疗记治疗', () => {
  const burn = (t: number, id: number, spell: string, amount: number) =>
    line(t, `SPELL_DAMAGE,${healer1},${boss},${id},"${spell}",2,${snap(idOf(boss), 4000)},${amount},${amount},-1,2,0,0,0,nil,nil,nil,ST`)
  const f = encounter(
    success(11, healer1, boss, 27243, '噬灵疫病'),
    burn(11.01, 27243, '噬灵疫病', 700),
    heal(11.02, healer1, healer1, 27243, '噬灵疫病', 5000, 300),
    success(14, healer1, none, 15237, '神圣新星'),
    burn(14.01, 15237, '神圣新星', 80),
    heal(14.01, healer1, tank, 15237, '神圣新星', 5000, 200, 50),
    heal(14.01, healer1, dps, 15237, '神圣新星', 5000, 200),
  )
  const spans = fightCasts(f).units.get(idOf(healer1))!
  assert.deepEqual(spans.map((s) => [s.spell, s.amount, s.excess, s.mends]), [
    ['噬灵疫病', 700, undefined, undefined],
    ['神圣新星', 350, 50, true],
  ])
})

const add = 'Creature-0-1-2-3-91001-0001,"Add",0x10a48,0'
/** A blow of a member. */
const strike = (t: number, who: string, to: string, id: number, spell: string, amount: number, tick = false) =>
  line(t, `${tick ? 'SPELL_PERIODIC_DAMAGE' : 'SPELL_DAMAGE'},${who},${to},${id},"${spell}",2,${snap(idOf(to), 4000)},${amount},${amount},-1,2,0,0,0,nil,nil,nil,ST`)
const aura = (t: number, change: string, who: string, to: string, id: number, spell: string, kind = 'BUFF') =>
  line(t, `SPELL_AURA_${change},${who},${to},${id},"${spell}",2,${kind}`)
/** What the page says about the casts of one member. */
const said = (f: ReturnType<typeof encounter>, who: string) =>
  (fightCasts(f).units.get(idOf(who)) ?? []).map(({ spell, dst, targets, amount, self, hurt }) => [
    spell, dst, targets?.length, amount, self, hurt,
  ])

test('施法的目标是被打中的单位，伤害只打在自己身上才叫自伤', () => {
  const [me, foe] = [idOf(healer2), idOf(boss)]
  const f = encounter(
    // The log writes the aura of the caster first, then a cast without a target.
    aura(11, 'APPLIED', healer2, healer2, 20924, '奉献'),
    success(11.001, healer2, none, 20924, '奉献'),
    ...[1, 2, 3, 4, 5, 6, 7, 8].map((n) => strike(11 + n, healer2, boss, 1280349, '奉献', 100)),
    strike(13, healer2, add, 1280349, '奉献', 50),
    aura(19, 'REMOVED', healer2, healer2, 20924, '奉献'),
    success(20, healer2, none, 27869, '黑暗符文'),
    strike(20, healer2, healer2, 27869, '黑暗符文', 900),
    // This one hurts everybody near it. The two amounts never add up.
    success(21, healer2, none, 13241, '地精工兵炸药'),
    strike(21, healer2, healer2, 13241, '地精工兵炸药', 500),
    strike(21, healer2, boss, 13241, '地精工兵炸药', 700),
    strike(21, healer2, add, 13241, '地精工兵炸药', 600),
    // It strengthens its caster and weakens an enemy, but nobody is hurt.
    aura(23, 'APPLIED', healer2, healer2, 1160, '挫志怒吼'),
    success(23, healer2, none, 1160, '挫志怒吼'),
    aura(23, 'APPLIED', healer2, boss, 1160, '挫志怒吼', 'DEBUFF'),
    // Everybody gets it, and the caster is one of them.
    success(24, healer2, none, 25289, '战斗怒吼'),
    aura(24, 'APPLIED', healer2, healer2, 25289, '战斗怒吼'),
    aura(24, 'APPLIED', healer2, tank, 25289, '战斗怒吼'),
    // An instant kill has no amount.
    success(26, healer2, tank, 19752, '神圣干涉'),
    line(26, `SPELL_INSTAKILL,${healer2},${healer2},19752,"神圣干涉",2,0`),
    dies(26, healer2),
  )
  assert.deepEqual(said(f, healer2), [
    ['奉献', foe, 2, 850, undefined, undefined],
    ['黑暗符文', me, 1, 900, true, undefined],
    ['地精工兵炸药', foe, 2, 1300, undefined, 500],
    ['挫志怒吼', foe, 1, undefined, undefined, undefined],
    ['战斗怒吼', me, 2, undefined, undefined, undefined],
    ['神圣干涉', idOf(tank), 1, undefined, undefined, undefined],
  ])
})

test('施法者身上的光环还在，同名的伤害就归那一次；陷阱等人踩，另起名字的效果也归本来的技能', () => {
  const foe = idOf(boss)
  const f = encounter(
    aura(11, 'APPLIED', healer2, healer2, 20293, '正义圣印'),
    success(11, healer2, none, 20293, '正义圣印'),
    strike(12, healer2, boss, 25713, '正义圣印', 10),
    strike(20, healer2, boss, 25713, '正义圣印', 10),
    // The next one takes its place. Its hits are its own, the last one is nobody's.
    aura(21, 'REMOVED', healer2, healer2, 20293, '正义圣印'),
    aura(21, 'APPLIED', healer2, healer2, 20293, '正义圣印'),
    success(21, healer2, none, 20293, '正义圣印'),
    strike(25, healer2, boss, 25713, '正义圣印', 30),
    aura(25.5, 'REMOVED', healer2, healer2, 20293, '正义圣印'),
    strike(29, healer2, boss, 25713, '正义圣印', 99),
    // Without an aura that says until when, a later hit of the same name is no part of the cast.
    success(11, dps, boss, 116, '寒冰箭'),
    strike(12, dps, boss, 116, '寒冰箭', 200),
    strike(16, dps, boss, 116, '寒冰箭', 200),
    success(12, tank, none, 14317, '爆炸陷阱'),
    strike(24, tank, boss, 14315, '爆炸陷阱', 300),
    aura(24, 'APPLIED', tank, boss, 1334709, '爆炸陷阱', 'DEBUFF'),
    strike(26, tank, boss, 1334709, '爆炸陷阱', 40, true),
    success(13, healer1, none, 11684, '地狱烈焰'),
    aura(13, 'APPLIED', healer1, healer1, 11684, '地狱烈焰'),
    ...[1, 2, 3].flatMap((n) => [
      strike(13 + n, healer1, healer1, 11684, '地狱烈焰', 90, true),
      strike(13 + n, healer1, boss, 11685, '地狱烈焰效果', 200),
    ]),
  )
  assert.deepEqual(said(f, healer2), [
    ['正义圣印', foe, 1, 20, undefined, undefined],
    ['正义圣印', foe, 1, 30, undefined, undefined],
  ])
  assert.deepEqual(said(f, dps), [['寒冰箭', foe, 1, 200, undefined, undefined]])
  assert.deepEqual(said(f, tank), [['爆炸陷阱', foe, 1, 340, undefined, undefined]])
  assert.deepEqual(said(f, healer1), [['地狱烈焰', foe, 1, 600, undefined, 270]])
  assert.deepEqual(castsOf(f, healer1), [['地狱烈焰', 'channel', 3, 6]])
})

test('护盾按吸收的时刻计入，开战前上的也算，整场和总览、个人页、今日总结一致', () => {
  const absorbed = (t: number, on: string, amount: number) => line(t,
    `SPELL_ABSORBED,${boss},${on},${healer1},17,"真言术：盾",2,${amount},900,nil`)
  const pet = 'Pet-0-1-2-3-416-0001,"小鬼",0x1114,0'
  const f = encounter(
    // The first shield was cast before the pull: there is no cast to give it to.
    absorbed(11, tank, 300), success(12, healer1, dps, 17, '真言术：盾'), absorbed(13, dps, 200),
    line(14, `SPELL_DAMAGE,${pet},${boss},7799,"火焰箭",4,20,20,-1,4,0,0,0,nil,nil,nil,ST`),
    absorbed(15, pet, 50),
  )
  const r = roster(f, false)
  const me = idOf(healer1)
  const row = teamProfile(f, r, 'heal').rows.find((x) => x.actor.id === me)!
  const all = pullStats([f], 'all')
  assert.deepEqual([
    castFigures(f, castTimeline(f, me), 0, 20).shield, row.shield,
    playerStats(f, r, me, 'absorb', [0, 20], 'skill').total, all.shield, snapshot(f, 20, false).stats.absorbs,
  ], [550, 550, 550, 550, 550])
  assert.equal(castFigures(f, castTimeline(f, me), 0, 2).shield, 300)
  for (const f of demo.slice(12, 18)) {
    const r = roster(f, false)
    for (const { actor, shield } of teamProfile(f, r, 'heal').rows)
      assert.equal(castFigures(f, castTimeline(f, actor.id), 0, f.duration).shield, shield)
  }
})

test('自起后再次阵亡分两段，神牧延迟死亡期间的正血量不算复活', () => {
  const id = 'Player-1-0002'
  const f = encounter(
    dies(12, healer1),
    line(15, `SPELL_CAST_SUCCESS,${healer1},${healer1},10448,"复生后施法",8,${snap(id,1000)}`),
    dies(18, healer1),
    line(22, `SPELL_CAST_SUCCESS,${healer1},${healer1},10965,"治疗",2,${snap(id,5000)}`),
  )
  f.events.filter(e => e.kind === 'death')[1].loggedAt = 23
  assert.deepEqual(deadTimes(f, id), { deaths: [2, 8], dead: [[2, 5], [8, 20]] })
})

// ---- 断疗 ----

const gapsOf = (f: ReturnType<typeof encounter>, rule = { line: 70, min: 3 }) => {
  const care = readCare(f, fightCasts(f))
  const { gaps, lowest } = healingGaps(care, rule)
  return { care, gaps, lowest, deaths: deathRows(care, rule, gaps) }
}
const span = (g: { from: number; to: number; end: string }) => [g.from, g.to, g.end]

test('自身回复、持续治疗、触发治疗和旧护盾都不终止断疗，只在旁边计数', () => {
  const f = encounter(
    success(10.5, healer1, tank, 139, '恢复'),
    success(10.6, healer1, tank, 17, '真言术：盾'),
    success(10.8, healer2, healer2, 635, '圣光术'),
    heal(10.8, healer2, healer2, 635, '圣光术', 5000, 100),
    hit(12, tank, 3000, 2000),
    heal(13, tank, tank, 20343, '圣光审判', 3060, 60),
    heal(13.5, healer1, tank, 139, '恢复', 3100, 40, 0, true),
    line(14, `SPELL_ABSORBED,${boss},${tank},999,"顺劈",1,${healer1},17,"真言术：盾",2,30,0,nil`),
    heal(14.5, healer2, tank, 1243, '神性圣契', 3150, 50),
    heal(15, tank, tank, 20343, '圣光审判', 3210, 60),
    hit(18, tank, 0, 3210),
    dies(18.01, tank),
  )
  const { gaps, deaths } = gapsOf(f)
  assert.equal(gaps.length, 1)
  assert.deepEqual(span(gaps[0]), [2, 8.01, 'death'])
  const { self, ticks, absorbed, procs, taken, hits, low, high } = gaps[0]
  assert.deepEqual({ self, ticks, absorbed, procs }, { self: 120, ticks: 1, absorbed: 30, procs: 1 })
  assert.deepEqual([taken, hits, low, high], [5210, 2, 60, 64.2])
  assert.equal(deaths[0].gap, gaps[0])
  assert.equal(deaths[0].help!.toFixed(2), '7.41')
})

test('断疗从血量跌破线开始，到队友施法、回到线上或阵亡为止', () => {
  const f = encounter(
    // Twelve seconds at full health before the first hit are no gap.
    hit(22, tank, 3000, 2000),
    // A heal that is all overheal is still a heal.
    success(25.5, healer1, tank, 2061, '快速治疗'),
    heal(25.52, healer1, tank, 2061, '快速治疗', 3000, 900, 900),
    // Brought back over the line by the member's own potion.
    heal(29, tank, tank, 17534, '特效治疗药水', 4000, 1000),
    hit(12, dps, 3400, 1600),
    hit(14.9, dps, 3300, 100),
    success(14.95, healer1, dps, 2061, '快速治疗'),
    heal(14.95, healer1, dps, 2061, '快速治疗', 5000, 1700),
  )
  const { gaps } = gapsOf(f)
  assert.deepEqual(gaps.map(span), [[12, 15.5, 'help'], [15.5, 19, 'recovered']])
  // Both choices change the result.
  assert.deepEqual(gapsOf(f, { line: 50, min: 3 }).gaps, [])
  assert.deepEqual(gapsOf(f, { line: 70, min: 4 }).gaps, [])
  assert.equal(gapsOf(f, { line: 70, min: 2 }).gaps.length, 3)
})

test('从线上一击致死不算断疗，标为一击；连续几下打死的不标', () => {
  const f = encounter(
    hit(12, tank, 4500, 500),
    hit(20, tank, 0, 4500),
    dies(20.01, tank),
    hit(24, dps, 2600, 2400),
    hit(24.5, dps, 0, 2600),
    dies(24.51, dps),
  )
  const { gaps, deaths } = gapsOf(f)
  assert.deepEqual(gaps, [])
  assert.deepEqual(deaths.map((d) => [d.who, d.oneHit, d.before, d.blow!.amount]), [
    [idOf(tank), 90, 90, 4500],
    [idOf(dps), undefined, 52, 2600],
  ])
})

test('复活后单独检查断疗', () => {
  const f = encounter(
    hit(12, tank, 3000, 2000),
    dies(16, tank),
    line(20, `SPELL_RESURRECT,${healer2},${tank},20484,"复生",8`),
    line(20, `SPELL_CAST_SUCCESS,${tank},${tank},100,"站起",1,${snap(idOf(tank), 1500)}`),
    dies(25, tank),
  )
  assert.deepEqual(gapsOf(f).gaps.map(span), [[10, 15, 'death'], [2, 6, 'death']])
})

test('刚施放的恢复或护盾也终止断疗，引导治疗在每一跳都算在治疗', () => {
  const f = encounter(
    hit(12, tank, 2000, 3000),
    success(14, healer1, tank, 139, '恢复'),
    heal(17, healer1, tank, 139, '恢复', 2100, 100, 0, true),
    success(17, healer2, tank, 1022, '圣盾祝福'),
    line(29, `SPELL_AURA_REMOVED,${healer2},${tank},1022,"圣盾祝福",2,BUFF,400`),
    hit(18, dps, 2000, 3000),
    success(18.5, healer2, dps, 740, '宁静'),
    ...[1, 2, 3, 4, 5].map((n) => heal(18.5 + n * 2, healer2, dps, 740, '宁静', 2000 + 100 * n, 100, 0, true)),
  )
  const { gaps } = gapsOf(f, { line: 70, min: 2.5 })
  assert.deepEqual(gaps.map((g) => [g.who, ...span(g)]), [
    [idOf(tank), 7, 20, 'over'],
    [idOf(tank), 4, 7, 'help'],
  ])
})

test('治疗按给队友的施法认定：吸血的输出不算，阵亡的治疗不再计入存活', () => {
  const f = encounter(
    success(11, healer1, tank, 2061, '快速治疗'),
    heal(11, healer1, tank, 2061, '快速治疗', 5000, 1000),
    success(12, healer2, dps, 635, '圣光术'),
    heal(12, healer2, dps, 635, '圣光术', 5000, 900),
    // Leech heals its owner only.
    ...[13, 14, 15, 16].map((t) => heal(t, dps, dps, 23880, '嗜血', 5000, 2000)),
    hit(18, tank, 3000, 2000),
    dies(20, healer2),
    success(21, healer1, dps, 2061, '快速治疗'),
    heal(21, healer1, dps, 2061, '快速治疗', 5000, 700),
    dies(22, tank),
  )
  const { care, gaps, deaths } = gapsOf(f)
  assert.deepEqual(care.healers.map((h) => [h.actor.id, h.total]), [[idOf(healer1), 1700], [idOf(healer2), 900]])
  assert.deepEqual(span(gaps[0]), [8, 12, 'death'])
  assert.deepEqual([gaps[0].healers, gaps[0].lost.map((e) => [e.dst, e.t])], [[2, 1], [[idOf(healer2), 10]]])
  assert.deepEqual(care.healers.map((h) => castsDuring(h, 8, 12).map((s) => [s.end, s.dst])), [[[11, idOf(dps)]], []])
  assert.deepEqual(deaths.map((d) => [d.who, d.healers]), [[idOf(healer2), 1], [idOf(tank), 1]])
})

test('没有读完的治疗单独列出，不算给了治疗，也不终止断疗', () => {
  const f = encounter(
    success(11, healer1, tank, 2060, '强效治疗术'),
    heal(11, healer1, tank, 2060, '强效治疗术', 5000, 900),
    hit(12, tank, 3000, 2000),
    start(13, healer1, 2060, '强效治疗术'),
    line(14, `SPELL_INTERRUPT,${boss},${healer1},800,"法术封锁",1,2060,"强效治疗术",2`),
    start(15, healer1, 2060, '强效治疗术'),
    dies(17, healer1),
    dies(18, tank),
  )
  const { care, gaps } = gapsOf(f)
  assert.deepEqual(gaps.map(span), [[2, 8, 'death']])
  assert.deepEqual(care.healers[0].casts.map((s) => s.end), [1])
  assert.deepEqual(care.healers[0].lost.map((s) => [s.status, s.end, s.cause]), [
    ['interrupted', 4, undefined],
    ['cut', 7, 'died'],
  ])
})

test('日志没有血量时按连续承伤列出', () => {
  const f = encounter(
    success(12, healer1, tank, 2061, '快速治疗'),
    heal(12, healer1, tank, 2061, '快速治疗', 5000, 10),
    ...[13, 15, 17, 19].map((t) => hit(t, tank, 4000, 100)),
    success(20, healer1, tank, 2061, '快速治疗'),
    heal(20, healer1, tank, 2061, '快速治疗', 5000, 10),
    // One hit is no pressure, and neither are two that come far apart.
    hit(21, dps, 4000, 100),
    hit(29, dps, 4000, 100),
    // Nothing happens for ten seconds, so the time runs from the first of these hits.
    ...[22, 24, 26].map((t) => hit(t, healer2, 4000, 500)),
  )
  for (const a of f.actors) a.samples = []
  const { care, gaps, lowest } = gapsOf(f)
  assert.equal(care.health, false)
  assert.deepEqual(gaps.map((g) => [g.who, ...span(g), g.taken, g.hits, g.low]), [
    [idOf(healer2), 12, 16, 'over', 1500, 3, undefined],
    [idOf(tank), 2, 10, 'help', 400, 4, undefined],
  ])
  assert.equal(lowest, undefined)
})

const demo = parseLog(exampleBattle(), 'demo.txt').fights
const named = (f: (typeof demo)[number], id: string) =>
  f.actors.find((a) => a.id === id)!.name.replace(/-PvP-CN$/, '')

test('演示的击杀：一位牧师 30 秒里的施法与设计稿一致', () => {
  const f = demo[17]
  const priest = castTimeline(f, f.recorder!)
  assert.deepEqual([named(f, f.recorder!), priest.timed, priest.cancels], ['祈风-铃兰', false, false])
  const sum = castFigures(f, priest, 20, 50)
  assert.deepEqual(
    { ...sum, pause: +sum.pause.toFixed(1) },
    {
      done: 16, failed: 0, interrupted: 0, cut: 0, damage: 0, heal: 11257, overheal: 4076,
      shield: 1746, gains: 8, mana: 2074, waste: 92, pause: 2,
    },
  )
  assert.equal(priest.spans.filter((s) => within(s, 20, 50)).length, 24)
  assert.equal(priest.spans.filter((s) => s.periodic && within(s, 20, 50)).length, 6)
  const foe = f.actors.find((a) => a.kind === 'boss')!
  const fatal = fightCasts(f).units.get(foe.id)!.filter((s) => s.kills)
  assert.deepEqual(fatal.map((s) => [s.spell, s.end, named(f, s.kills![0])]), [['无情推进', 35.5, '星砂-猫薄荷']])
})

test('演示的击杀没有断疗，唯一的阵亡是满血被一击', () => {
  const f = demo[17]
  const { gaps, lowest, deaths } = gapsOf(f)
  assert.deepEqual(gaps, [])
  assert.deepEqual(
    [named(f, lowest!.who), Math.round(lowest!.pct), Math.floor(lowest!.t), lowest!.healed!.toFixed(1)],
    ['风栖-长弓', 60, 31, '0.7'],
  )
  assert.deepEqual(
    deaths.map((d) => [named(f, d.who), d.oneHit, d.before, d.help, d.healers, d.blow!.spell, d.blow!.amount]),
    [['星砂-猫薄荷', 100, 100, undefined, 2, '无情推进', 3500]],
  )
})

test('演示的未击杀：断疗、阵亡前的血量与最后一次队友治疗', () => {
  const f = demo[14]
  const { gaps, deaths } = gapsOf(f)
  const one = (n: number | undefined) => n?.toFixed(1)
  // 暗鸦-无声 was resurrected. Both stretches of that name are from the second life.
  assert.deepEqual(
    gaps.map((g) => [named(f, g.who), one(g.from), one(g.seconds), g.end, Math.round(g.low!), g.taken, g.hits]),
    [
      ['祈风-铃兰', '182.3', '6.0', 'death', 52, 1810, 1],
      ['暗鸦-无声', '186.3', '4.7', 'death', 30, 1689, 2],
      ['风栖-长弓', '189.5', '3.1', 'death', 19, 2573, 4],
      ['暗鸦-无声', '182.5', '3.8', 'help', 27, 1920, 3],
      ['北辰-铁砧', '180.6', '3.7', 'help', 31, 1556, 3],
    ],
  )
  assert.deepEqual(
    [gaps[0].high === gaps[0].low, gaps[0].healers, gaps[0].lost.map((e) => named(f, e.dst))],
    [true, [1, 0], ['松果-橡木']],
  )
  assert.deepEqual(
    deaths.map((d) => [named(f, d.who), Math.round(d.before!), one(d.help), d.healers, !!d.gap]),
    [
      ['暗鸦-无声', 87, '6.0', 2, false],
      ['弦月-照山河', 76, '0.9', 2, false],
      ['北辰-铁砧', 58, '1.7', 2, false],
      ['松果-橡木', 100, '47.1', 1, false],
      ['祈风-铃兰', 52, '6.0', 0, true],
      ['弥光-远行者', 82, '33.1', 0, false],
      ['星砂-猫薄荷', 15, '2.0', 0, false],
      ['暗鸦-无声', 48, '4.7', 0, true],
      ['浅海-盐汽水', 82, '13.2', 0, false],
      ['冬梨-不加冰', 79, '49.7', 0, false],
      ['风栖-长弓', 55, '8.3', 0, true],
    ],
  )
  const blind = structuredClone(f)
  for (const a of blind.actors) a.samples = []
  const listed = gapsOf(blind).gaps.find((g) => named(f, g.who) === '北辰-铁砧')!
  assert.deepEqual([one(listed.from), one(listed.seconds), listed.taken, listed.hits], ['176.3', '8.0', 2248, 5])
})
