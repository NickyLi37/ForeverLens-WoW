import assert from 'node:assert/strict'
import test from 'node:test'
import { buildCastTimeline, buildHealingGaps, defaultHealingTarget } from '../src/castTimeline.ts'
import { parseLog } from '../src/parser.ts'

const tank = 'Player-1-0001,"Tank-Realm",0x511,0'
const healer1 = 'Player-1-0002,"Priest-Realm",0x514,0'
const healer2 = 'Player-1-0003,"Paladin-Realm",0x514,0'
const dps = 'Player-1-0004,"Mage-Realm",0x514,0'
const boss = 'Creature-0-1-2-3-91000-0001,"Boss",0x10a48,0'
const none = '0000000000000000,nil,0x80000000,0'

function line(t: number, body: string) {
  const date = new Date(Date.UTC(2026, 11, 2, 8) + Math.round(t * 1000))
  return '12/2/2026 ' + date.toISOString().slice(11, 23) + '8  ' + body
}
function snap(id: string, hp: number, max = 5000) {
  return [id, '0000000000000000', hp, max, 0, 0, 0, 0, 0, 0, 0, 3000, 4000, 0, 1, 2, 0, 0, 60].join(',')
}

test('施法时间线配对读条与结算目标，选择性保留取消的读条而忽略瞬发狂按', () => {
  const log = [
    line(0, 'COMBAT_LOG_VERSION,22,ADVANCED_LOG_ENABLED,1,BUILD_VERSION,1.60.1,PROJECT_ID,18'),
    line(0, 'ZONE_CHANGE,1,"Test",1'),
    line(10, 'ENCOUNTER_START,9001,"Boss",1,5,1'),
    // Button-mashing failed cast with no SPELL_CAST_START -> ignored!
    line(11, `SPELL_CAST_FAILED,${healer1},${none},2061,"快速治疗",2,"目标不在视野中"`),
    // Real cast: SPELL_CAST_START has empty target, healed target backfills from SPELL_HEAL
    line(12, `SPELL_CAST_START,${healer1},${none},2060,"强效治疗术",2`),
    line(14.5, `SPELL_CAST_SUCCESS,${healer1},${none},2060,"强效治疗术",2,${snap('Player-1-0002', 3000)}`),
    line(14.52, `SPELL_HEAL,${healer1},${tank},2060,"强效治疗术",2,${snap('Player-1-0001', 4200)},2400,2400,400,0,nil`),
    // Cancelled cast after 1.1s of casting -> recorded as failed!
    line(16, `SPELL_CAST_START,${healer1},${none},2060,"强效治疗术",2`),
    line(17.1, `SPELL_CAST_FAILED,${healer1},${none},2060,"强效治疗术",2,"已打断"`),
    // Summon event recorded!
    line(18, `SPELL_SUMMON,${healer1},Creature-0-1-2-3-7777-0001,"光明之泉",0x2114,0,724,"光明之泉",2`),
    // Instant shield
    line(22, `SPELL_CAST_SUCCESS,${healer1},${tank},17,"真言术：盾",2,${snap('Player-1-0002', 3000)}`),
    line(30, 'ENCOUNTER_END,9001,"Boss",1,5,1,20000'),
  ].join('\n')
  const f = parseLog(log, 'casts.txt').fights[0]
  assert.equal(f.events.filter((e) => e.kind === 'failed').length, 1)
  assert.equal(f.events.filter((e) => e.kind === 'summon').length, 1)

  const tl = buildCastTimeline(f, 'Player-1-0002')
  assert.equal(tl.counts.cast, 1)
  assert.equal(tl.counts.failed, 1)
  assert.equal(tl.counts.summon, 1)
  assert.equal(tl.counts.instant, 1)
  const greaterHeal = tl.spans.find((s) => s.status === 'cast')!
  assert.equal(greaterHeal.dst, 'Player-1-0001')
  assert.equal(greaterHeal.castTime, 2.5)
  assert.equal(greaterHeal.amount, 2000)
  assert.equal(greaterHeal.excess, 400)
  const cancelled = tl.spans.find((s) => s.status === 'failed')!
  assert.equal(cancelled.castTime, 1.1)
  assert.equal(cancelled.reason, '已打断')
  // A summon event alone is not proof of another player cast or a cooldown.
  assert.ok(tl.idleGaps.some((g) => g.from === 7.1 && g.to === 12))
})

function encounter(...events: string[]) {
  return parseLog([
    line(0, 'COMBAT_LOG_VERSION,22,ADVANCED_LOG_ENABLED,1,BUILD_VERSION,1.60.1,PROJECT_ID,18'),
    line(0, 'ZONE_CHANGE,1,"Test",1'),
    line(10, 'ENCOUNTER_START,9001,"Boss",1,5,1'),
    ...events,
    line(30, 'ENCOUNTER_END,9001,"Boss",1,5,1,20000'),
  ].join('\n'), 'timeline.txt').fights[0]
}

test('黑暗符文自伤和回蓝分列，同一毫秒的自用物品去重而独立触发保留', () => {
  const rune = line(12, `SPELL_ENERGIZE,${healer1},${healer1},27869,"黑暗符文",32,972,100,0,4000`)
  const proc = line(16, `SPELL_ENERGIZE,${healer1},${healer1},450554,"刹那洞见",2,200,0,0,4000`)
  const f = encounter(
    line(12, `SPELL_CAST_SUCCESS,${healer1},${healer1},27869,"黑暗符文",32`),
    line(12, `SPELL_DAMAGE,${healer1},${healer1},27869,"黑暗符文",32,746,746,-1,32,0,0,0,nil,nil,nil,ST`),
    rune, rune, proc, proc,
  )
  const id = 'Player-1-0002'
  const timeline = buildCastTimeline(f, id)
  assert.deepEqual(timeline.spans.map(s => [s.status, s.amount]), [
    ['instant', 746], ['mana', 972], ['mana', 200], ['mana', 200],
  ])
  assert.equal(timeline.spans[1].excess, 100)
  assert.equal(timeline.spells.find(s => s.spellId === 27869)?.amount, 746)
  const hidden = buildCastTimeline(f, id, { includeMana: false })
  assert.deepEqual(hidden.spans, [timeline.spans[0]])
  assert.equal(hidden.activePercent, timeline.activePercent)
})

test('读条中穿插瞬发仍能配对真实取消，停手不包含死亡时间', () => {
  const f = encounter(
    line(11, `SPELL_CAST_START,${healer1},${none},2060,"强效治疗术",2`),
    line(11.2, `SPELL_CAST_SUCCESS,${healer1},${healer1},17531,"大蓝",1`),
    line(12, `SPELL_CAST_FAILED,${healer1},${none},2060,"强效治疗术",2,"移动"`),
    line(16, `UNIT_DIED,${none},${healer1},0`),
    line(24, `SPELL_RESURRECT,${healer2},${healer1},20484,"复生",8`),
  )
  const timeline = buildCastTimeline(f, 'Player-1-0002')
  assert.equal(timeline.spans[0].reason, '移动')
  assert.equal(timeline.spans[0].castTime, 1)
  assert.deepEqual(timeline.idleGaps.map(g => g.duration), [3.3, 6])
  assert.equal(timeline.aliveSeconds, 12)
})

test('完全过量的治疗仍中止无直接治疗时段，复活后单独检查断疗', () => {
  const f = encounter(
    line(14, `SPELL_HEAL,${healer1},${tank},2061,"快速治疗",2,${snap('Player-1-0001', 5000)},1200,1200,1200,0,nil`),
    line(18, `UNIT_DIED,${none},${tank},0`),
    line(24, `SPELL_RESURRECT,${healer2},${tank},20484,"复生",8`),
    line(29, `UNIT_DIED,${none},${tank},0`),
  )
  const diag = buildHealingGaps(f, 'Player-1-0001')
  assert.equal(diag.lanes[0].totalOnTarget, 0)
  assert.equal(diag.lanes[0].overhealOnTarget, 1200)
  assert.deepEqual(diag.gaps.map(g => [g.from, g.to]), [[14, 19], [4, 8]])
})

test('自起后再次阵亡分两段，神牧延迟死亡期间的正血量不算复活', () => {
  const id = 'Player-1-0002'
  const f = encounter(
    line(12, `UNIT_DIED,${none},${healer1},0`),
    line(15, `SPELL_CAST_SUCCESS,${healer1},${healer1},10448,"复生后施法",8,${snap(id,1000)}`),
    line(18, `UNIT_DIED,${none},${healer1},0`),
    line(22, `SPELL_CAST_SUCCESS,${healer1},${healer1},10965,"治疗",2,${snap(id,5000)}`),
  )
  f.events.filter(e => e.kind === 'death')[1].loggedAt = 23
  assert.deepEqual(buildCastTimeline(f,id).deadSpans, [[2,5],[8,20]])
})

test('断疗排查定位坦克致死断疗窗口并同步显示每位治疗当时在做什么', () => {
  const log = [
    line(0, 'COMBAT_LOG_VERSION,22,ADVANCED_LOG_ENABLED,1,BUILD_VERSION,1.60.1,PROJECT_ID,18'),
    line(0, 'ZONE_CHANGE,1,"Test",1'),
    line(10, 'ENCOUNTER_START,9001,"Boss",1,5,1'),
    // Early heal on tank at t=2s
    line(11, `SPELL_CAST_START,${healer1},${none},2061,"快速治疗",2`),
    line(12, `SPELL_CAST_SUCCESS,${healer1},${none},2061,"快速治疗",2,${snap('Player-1-0002', 3000)}`),
    line(12.02, `SPELL_HEAL,${healer1},${tank},2061,"快速治疗",2,${snap('Player-1-0001', 4800)},1200,1200,0,0,nil`),
    // Healer 2 heals DPS at t=5s while tank takes heavy hits and drops
    line(13, `SPELL_DAMAGE,${boss},${tank},999,"顺劈",1,${snap('Player-1-0001', 3100)},1700,1700,-1,1,0,0,0,nil,nil,nil,ST`),
    line(14, `SPELL_CAST_START,${healer2},${none},19750,"圣光闪现",2`),
    line(15.5, `SPELL_CAST_SUCCESS,${healer2},${none},19750,"圣光闪现",2,${snap('Player-1-0003', 3000)}`),
    line(15.52, `SPELL_HEAL,${healer2},${dps},19750,"圣光闪现",2,${snap('Player-1-0004', 3500)},900,900,0,0,nil`),
    line(16, `SPELL_DAMAGE,${boss},${tank},999,"顺劈",1,${snap('Player-1-0001', 1200)},1900,1900,-1,1,0,0,0,nil,nil,nil,ST`),
    // Healer 1 starts casting too late and cancels
    line(16.2, `SPELL_CAST_START,${healer1},${none},2060,"强效治疗术",2`),
    line(17.5, `SPELL_CAST_FAILED,${healer1},${none},2060,"强效治疗术",2,"移动"`),
    line(18, `SPELL_DAMAGE,${boss},${tank},999,"顺劈",1,${snap('Player-1-0001', 0)},1500,1500,300,1,0,0,0,nil,nil,nil,ST`),
    line(18.01, `UNIT_DIED,${none},${tank},0`),
    line(25, 'ENCOUNTER_END,9001,"Boss",1,5,0,15000'),
  ].join('\n')
  const f = parseLog(log, 'gap.txt').fights[0]
  assert.equal(defaultHealingTarget(f), 'Player-1-0001')

  const diag = buildHealingGaps(f, 'Player-1-0001', 3.0)
  assert.equal(diag.deaths.length, 1)
  assert.equal(diag.gaps.length, 1)
  assert.equal(diag.gaps[0].endedInDeath, true)
  assert.ok(diag.gaps[0].duration >= 5.5)
  assert.equal(diag.gaps[0].damageTaken, 4800)
  assert.equal(diag.lanes.length, 2)
  assert.equal(diag.lanes[0].actor.id, 'Player-1-0002')
  assert.equal(diag.lanes[0].totalOnTarget, 1200)
  // Healer 2 is included so raid leader sees they were healing DPS during the gap!
  const pally = diag.lanes.find((l) => l.actor.id === 'Player-1-0003')!
  assert.equal(pally.totalOnTarget, 0)
  assert.ok(pally.spans.some((s) => !s.onTarget && s.dst === 'Player-1-0004'))
})
