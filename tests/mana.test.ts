import assert from 'node:assert/strict'
import test from 'node:test'
import { roster } from '../src/analysis.ts'
import { foldPulls, preferable } from '../src/attempts.ts'
import { briefData } from '../src/brief.ts'
import { combineFiles } from '../src/feed.ts'
import { preferences } from '../src/locale.ts'
import { manaName, manaRanking, manaReport, manaTable, manaTransfer } from '../src/mana.ts'
import { manaMarkers, manaSeries } from '../src/manaCurve.ts'
import type { Actor, Fight, LogEvent } from '../src/model.ts'
import { withoutNames } from '../src/nameless.ts'
import { parseLog } from '../src/parser.ts'
import { picturesOf } from '../src/slim.ts'
import { damageTargets, monsterTargets, reportLocation, teamProfile } from '../src/summary.ts'

const a = 'Player-1-00AA,"Heal-Sun-Mock-CN",0x511,0'
const b = 'Player-1-00BB,"Mage-Sky-Mock-CN",0x514,0'
const other = 'Player-1-00DD,"Other",0x548,0'
const boss = 'Creature-0-1-2-3-91000-0001,"Opponent",0x10a48,0'
const who = a.split(',')[0]
const mage = b.split(',')[0]
function line(t: number, body: string) {
  const date = new Date(Date.UTC(2026, 11, 2, 8) + Math.round(t * 1000))
  return '12/2/2026 ' + date.toISOString().slice(11, 23) + '8  ' + body
}
function effect(t: number, id: number, fields: string, src = a, dst = a, type = 'ENERGIZE') {
  return line(t, 'SPELL_' + type + ',' + src + ',' + dst + ',' + id + ',"Spell",1,' + fields)
}
function combat(...records: string[]) {
  const text = [
    line(0, 'COMBAT_LOG_VERSION,22,ADVANCED_LOG_ENABLED,1,BUILD_VERSION,1.60.1,PROJECT_ID,18'),
    line(0, 'ZONE_CHANGE,1,"Test",1'),
    effect(1, 17531, '1200,0,0,3200'),
    line(10, 'ENCOUNTER_START,9001,"Opponent",1,5,1'),
    effect(10, 133, '300,300,-1,4,0,0,0,nil,nil,nil,ST', b, boss, 'DAMAGE'),
    effect(10, 17, 'BUFF', a, a, 'AURA_APPLIED'),
    ...records,
    line(60, 'ENCOUNTER_END,9001,"Opponent",1,5,1,50000'),
    effect(60, 17531, '1200,0,0,3200'),
  ].join('\n')
  return parseLog(text, 'synthetic.txt')
}
const fight = (...records: string[]) => combat(...records).fights[0]
const gain = effect(12, 17531, '1730.0000,80.0000,0,3200')

test('slim reports keep inventory icons for regen auras and direct mana gains even without a gear snapshot', () => {
  const f = fight(effect(12, 23684, 'BUFF', a, a, 'AURA_APPLIED'), effect(13, 18385, '456,0,0,3200'))
  const icons = picturesOf([f])
  assert.ok(icons.has('spell/inv_misc_ticket_tarot_bluedragon_01'))
  assert.ok(icons.has('spell/inv_chest_cloth_38'))
})
const wisdom = effect(15, 25894, '20,2,0,3200', b, a, 'PERIODIC_ENERGIZE')

test('回蓝只归受益人，直接与周期事件分列，溢出不再扣减，首尾边界不串场', () => {
  const advanced = [who, '0000000000000000', 1000, 2000, 0, 0, 0, 0, 0, 0, 0, 3000, 3200, 0, 1, 2, 0, 0, 60]
  const f = fight(gain, wisdom, effect(19, 450554, [...advanced, 0, 200, 0, 3200].join(',')),
    effect(20, 17531, '1751,0,0,3400', b, b))
  const report = manaReport(f)
  assert.ok(report.tracked)
  assert.deepEqual(f.mana?.map((x) => [x.t, x.amount, x.waste, !!x.periodic]), [
    [2, 1730, 80, false], [5, 20, 2, true], [9, 0, 200, false], [10, 1751, 0, false],
  ])
  assert.deepEqual(f.restores?.map((x) => x.spell), [17531, 17531])
  assert.deepEqual(report.members.map((x) => [x.actor.id, x.amount, x.waste]), [[mage, 1751, 0], [who, 1750, 282]])
  assert.deepEqual(report.sources.map((x) => [x.id, x.events.length, x.amount]), [[17531, 2, 3481], [25894, 1, 20], [450554, 1, 0]])
  assert.equal(report.amount, 3501)
  assert.equal(report.waste, 282)
  assert.equal(manaRanking(report, 25894)[0].member.actor.id, who)
  assert.equal(manaRanking(report, 25894)[0].amount, 20)
  assert.equal(manaRanking(report, 450554)[0].waste, 200)
  assert.equal(f.actors.find((x) => x.id === who)?.samples[0].power, 3000)
  assert.equal(f.events.length, fight().events.length)
  const brief = briefData(f, [f], false, false, true, false)
  const mine = brief.mana.rows.find((row) => row.member === brief.mana.recorder)!
  assert.equal(f.recorder, who)
  assert.equal(brief.mana.amount, 3501)
  assert.equal(brief.mana.waste, 282)
  assert.notEqual(brief.mana.rows[0], mine)
  assert.deepEqual([mine.amount, mine.waste], [1750, 282])
  assert.deepEqual(mine.sources.map((s) => [s.id, s.count, s.amount, s.waste, s.at]), [
    [17531, 1, 1730, 80, 2], [25894, 1, 20, 2, 5], [450554, 1, 0, 200, 9],
  ])
  assert.doesNotMatch(JSON.stringify(brief.mana), /Player-|00AA|00BB|Heal-Sun|Mage-Sky/)
})

test('速览只认唯一的日志记录者，区分全溢出、无记录和身份冲突', () => {
  const brief = (f: Fight) => briefData(f, [f], false, false, true, false).mana
  const full = brief(fight(effect(13, 450554, '0,200,0,3200')))
  assert.equal(full.rows[0].member, full.recorder)
  assert.deepEqual([full.rows[0].amount, full.rows[0].waste], [0, 200])
  const otherOnly = brief(fight(effect(13, 450554, '200,0,0,3200', b, b)))
  assert.ok(otherOnly.recorder >= 0 && otherOnly.recorder !== otherOnly.rows[0].member)
  const shared = fight(gain, effect(13, 450554, '200,0,0,3200', b.replace('0x514', '0x511'), b))
  assert.equal(shared.recorder, undefined)
  assert.equal(brief(shared).recorder, -1)
  const old = brief({ ...shared, mana: undefined })
  assert.equal(old.tracked, false)
  assert.deepEqual(old.rows, [])
  const missing = brief(fight())
  assert.equal(missing.tracked, true)
  assert.ok(missing.recorder >= 0 && missing.rows.length === 0)
})

test('拒绝非蓝资源、团外角色、NPC、残缺值；同一时间的不同智慧审判触发都有效', () => {
  const proc = effect(14, 20353, '59,0,0,2000', boss)
  const f = fight(gain, gain, proc, proc, effect(15, 4000, '220,0,0,500', a, other),
    effect(16, 4000, '50,0,0,500', a, boss), effect(17, 1, '35,0,1,100'),
    ...['20,0,,500', '-1,0,0,500', '2,-1,0,500', '0,0,0,500', '10,,0,500', '1e7,0,0,500', '50,0'].map((x) => effect(18, 500, x)))
  const report = manaReport(f)
  assert.deepEqual(report.sources.map((s) => [s.id, s.events.length, s.amount]), [[17531, 1, 1730], [20353, 2, 118]])
  assert.equal(report.members.length, 1)
  assert.equal(report.amount, 1848)
  assert.equal(report.waste, 80)
})

function priest(f: Fight) {
  const actor = f.actors.find((x) => x.id === who)!
  actor.spec = 1487
  actor.attributes = { strength: 0, agility: 0, stamina: 0, intellect: 100, spirit: 250, armor: 0 }
  actor.talents = [{ node: 105843, rank: 3 }]
  return actor
}
const insight = { id: 450554, name: '刹那洞见' }
test('共享回蓝技能只有装备满足触发门槛时才标注具体套装', () => {
  const actor = priest(fight())
  assert.equal(manaName(insight, actor), '刹那洞见')
  actor.gear = Array.from({ length: 19 }, () => ({ id: 0, ilvl: 0 }))
  for (const [slot, id] of [[0, 226947], [2, 226951], [4, 226945]]) actor.gear[slot] = { id, ilvl: 60 }
  assert.equal(manaName(insight, actor), '刹那洞见')
  actor.gear[6] = { id: 226946, ilvl: 60 }
  assert.equal(manaName(insight, actor), '刹那洞见 · 坚贞 4 件')
  preferences('en', false)
  try {
    assert.equal(manaName(insight, actor), 'Sudden Insight · Vestments of the Virtuous 4pc')
    preferences('zh-TW', false)
    assert.equal(manaName(insight), '迅速洞察')
    assert.equal(manaName({ id: 29166, name: '激活' }), '啟動')
  } finally { preferences('zh-CN', false) }
})

const aura = (t: number, id: number, remove = false) =>
  effect(t, id, 'BUFF', b, a, remove ? 'AURA_REMOVED' : 'AURA_APPLIED')
test('激活、蓝龙只单列观察窗口与精神估算，期间喝药不归给增益', () => {
  const f = fight(aura(11, 29166), gain, aura(31, 29166, true), aura(33, 23684), aura(48, 23684, true))
  priest(f)
  const report = manaReport(f)
  assert.equal(report.amount, 1730)
  assert.equal(report.waste, 80)
  assert.deepEqual(report.members[0].buffs.map((b) => [b.id, b.seconds, b.triggers, b.estimate]), [
    [29166, 20, 1, [3000, 3375]], [23684, 15, 1, [141, 281]],
  ])
  assert.equal(report.sources.length, 1)
  const table = manaTable(roster(f, true), report)
  assert.equal(table.length, 4)
  assert.deepEqual(table[2].slice(3), ['', '', '', 1, 20, 0, 3000, 3375, '', '', ''])
  assert.ok(!JSON.stringify(table).includes('Heal-Sun'))
})

test('增益窗口只累计同种资源、同上限且存活的相邻快照回升，不能再加到日志实得', () => {
  const f = fight(aura(11, 29166), gain, aura(31, 29166, true))
  const actor = priest(f)
  const snap = (t: number, power: number, cap = 3200, resource = 0, hp = 100) =>
    ({ t, power, cap, resource, hp, max: 100, x: 0, y: 0, facing: 0 })
  actor.samples = [
    snap(.4, 0), snap(1, 820), snap(2, 2600), snap(3, 1950), snap(4, 2013),
    snap(5, 2500, 3300), snap(6, 3000), snap(7, 100, 3200, 3),
    snap(8, 2000), snap(9, 0, 3200, 0, 0), snap(10, 300), snap(13, 2400), snap(21, 2700),
  ]
  f.events.push({ t: 11, src: '', dst: who, kind: 'death', spell: '' })
  const report = manaReport(f)
  assert.deepEqual(report.members[0].buffs[0].observed, { rise: 1843, unattributed: 113, seconds: 3 })
  assert.equal(report.amount, 1730)
  const quick = briefData(f, [f], false, false, true, false).mana
  assert.deepEqual(quick.rows[0].buffs[0].observed, { rise: 1843, unattributed: 113, seconds: 3 })
  assert.equal(quick.amount, 1730)
  actor.samples = [snap(1, 3000), snap(2, 2000)]
  assert.deepEqual(manaReport(f).members[0].buffs[0].observed, { rise: 0, unattributed: 0, seconds: 1 })
  const partial = fight(aura(11, 29166))
  priest(partial).samples = actor.samples
  assert.equal(manaReport(partial).members[0].buffs[0].observed, undefined)
})

const manaSnapshot = (t: number, power: number | string, resource: number | string = 0, cap = 5000) =>
  effect(t, 2061, [who, '0000000000000000', 1000, 2000, 0, 0, 0, 0, 0, 0, resource, power,
    cap, 0, 1, 2, 0, 0, 60].join(','), a, a, 'CAST_SUCCESS')

test('同毫秒回蓝附带其他人的蓝量时，保留受益人之前的采样并在下一段扣除实得', () => {
  const otherSnap = [mage, '0000000000000000', 1000, 2000, 0, 0, 0, 0, 0, 0, 0, 1900,
    5000, 0, 1, 2, 0, 0, 60]
  const gain = effect(12, 20353, [...otherSnap, 59, 0, 0, 5000].join(','), b, a)
  const f = fight(manaSnapshot(11, 1000), manaSnapshot(12, 1030), gain, manaSnapshot(13, 1089))
  assert.equal(f.mana?.[0].afterSnap, true)
  const row = manaReport(f).members[0]
  assert.equal(row.observed?.unattributed, 30)
  const markers = manaMarkers(manaSeries(f, row.actor), row, 20353, false)
  assert.equal(markers.find(m => m.gain)?.sample, undefined)
  const updated = fight(manaSnapshot(11, 1000), manaSnapshot(12, 1030), gain, manaSnapshot(12, 1089))
  assert.equal(updated.mana?.[0].afterSnap, undefined)
  assert.equal(manaReport(updated).members[0].observed?.unattributed, 30)
})

test('按相邻采样扣除实际回蓝，施法抵消的部分不影响后续采样，溢出不抵扣', () => {
  const f = fight(aura(11, 29166), aura(12, 23684), manaSnapshot(13, 1000),
    effect(14, 17531, '1800,40,0,5000'), effect(14, 17531, '1800,40,0,5000'),
    manaSnapshot(14, 2400), manaSnapshot(14, 2500), manaSnapshot(15, 2800),
    effect(15.5, 20353, '59,0,0,5000', b), effect(15.5, 20353, '59,0,0,5000', b),
    effect(16, 450554, '0,200,0,5000'), manaSnapshot(16, 3000),
    aura(27, 23684, true), aura(31, 29166, true), manaSnapshot(33, 3300))
  const report = manaReport(f), row = report.members[0]
  assert.deepEqual([row.amount, row.waste], [1918, 240])
  // The final 300 mana are a net change over an unsampled 17 seconds.
  assert.deepEqual(row.observed, { rise: 2300, unattributed: 682, seconds: 20, acrossGaps: 300 })
  assert.equal(row.buffs.length, 2)
  for (const buff of row.buffs)
    assert.deepEqual(buff.observed, { rise: 2000, unattributed: 382, seconds: 3 })
  const quick = briefData(f, [f], false, false, true, false)
  assert.deepEqual(quick.mana.rows[0].observed, row.observed)
  const csv = manaTable(roster(f, true), report)
  assert.ok(csv.every((line) => line.length === csv[0].length))
  assert.deepEqual(csv.at(-1)?.slice(11), [20, 2300, 682])
  assert.deepEqual(csv.at(-2)?.slice(11), [3, 2000, 382])
  assert.equal(csv.slice(1).reduce((n, line) => n + Number(line[4]), 0), row.amount)
  assert.doesNotMatch(manaTransfer(f, roster(f, true), report)!, /2300|,682,|,382,/)
})

test('仅有蓝条回升也能查看记录者，不进入实得或旧版导入格式', () => {
  const f = fight(manaSnapshot(11, 0), manaSnapshot(12, 305))
  const report = manaReport(f)
  assert.equal(report.amount, 0)
  assert.equal(report.sources.length, 0)
  assert.deepEqual(report.members[0].observed, { rise: 305, unattributed: 305, seconds: 1 })
  assert.equal(manaTransfer(f, roster(f, true), report), undefined)
  const mixed = fight(manaSnapshot(11, 0), manaSnapshot(12, 305), effect(14, 20353, '59,0,0,5000', b, b))
  const other = manaReport(mixed)
  assert.deepEqual(other.members.map((x) => x.actor.id), [mage, who])
  const old = manaTransfer(mixed, roster(mixed, true), other)!
  assert.match(old, /,0,1;P,/)
  assert.doesNotMatch(old, /305/)
  assert.equal(manaReport({ ...f, mana: undefined }).members.length, 0)
})

test('空蓝量字段、变形、上限变化和死亡不算回升，区间外与前一时刻的回蓝不冲抵', () => {
  const f = fight(manaSnapshot(11, 900), manaSnapshot(12, ''), manaSnapshot(13, 2000, ''),
    manaSnapshot(14, 3000), manaSnapshot(15, 100, 3), manaSnapshot(16, 4500),
    manaSnapshot(17, 4700, 0, 6000), manaSnapshot(18, 1500),
    effect(19, 20353, '59,0,0,5000'), manaSnapshot(19, 2000), manaSnapshot(20, 2030))
  f.events.push({ t: 8.5, kind: 'death', src: '', dst: who, spell: '' })
  const report = manaReport(f)
  assert.deepEqual(report.members[0].observed, { rise: 30, unattributed: 30, seconds: 1 })
  assert.equal(report.amount, 59)
})

test('缺少属性、起止不全、增益重叠和已有直接回蓝时不重复估算', () => {
  const partial = fight(aura(32, 29166, true), aura(35, 23684))
  priest(partial)
  const buffs = manaReport(partial).members[0].buffs
  assert.deepEqual(buffs.map((b) => [b.triggers, b.seconds, b.incomplete, b.estimate]), [
    [0, 20, true, undefined], [1, 15, true, undefined],
  ])
  const overlap = fight(aura(12, 29166), aura(15, 23684), aura(30, 23684, true), aura(32, 29166, true))
  priest(overlap)
  const report = manaReport(overlap)
  assert.equal(report.amount, 0)
  assert.equal(report.members[0].buffs.length, 2)
  assert.ok(report.members[0].buffs.every((b) => !b.estimate))
  const direct = fight(aura(12, 29166), effect(14, 29166, '200,10,0,3200'), aura(32, 29166, true))
  priest(direct)
  assert.equal(manaReport(direct).members[0].buffs[0].estimate, undefined)
  assert.equal(manaReport(fight(aura(12, 29166), aura(32, 29166, true))).members[0].buffs[0].estimate, undefined)
  for (const id of [23688, 1213421, 1213422]) {
    const variant = fight(aura(14, id), aura(29, id, true))
    priest(variant)
    const buff = manaReport(variant).members[0].buffs[0]
    assert.equal(buff.seconds, 15)
    assert.equal(buff.estimate, undefined)
  }
})

test('剪贴板只含一场汇总，保护匿名名、剔除控制字符，过量内容不截断导入', () => {
  const f = fight(gain, wisdom)
  const r = roster(f, true), report = manaReport(f)
  const payload = manaTransfer(f, r, report, true)!
  assert.match(payload, /^FLM1,Opponent,08:00:10,50,1,1;P,队员 02,0,2;S,17531,特效法力药水,1730,80,1;S,25894,强效智慧祝福,20,2,1;END$/)
  assert.doesNotMatch(payload, /Heal|Mage|Player-|Creature-|\.txt/)
  f.name = 'Fake;S,1,|c12345678\n#'
  report.members[0].actor.name = 'Bad;END|r'
  const cleaned = manaTransfer(f, roster(f, false), report)!
  assert.equal(cleaned.split(';').length, 5)
  assert.doesNotMatch(cleaned, /[|\n]/)
  const members = Array(40).fill({ ...report.members[0], sources: Array(60).fill(report.sources[0]) })
  assert.equal(manaTransfer(f, r, { ...report, members }), undefined)
  assert.equal(manaTransfer(f, r, { ...report, members: Array(41).fill(report.members[0]) }), undefined)
  assert.equal(manaTransfer(f, r, manaReport(fight())), undefined)
})

test('重新导入升级旧战报，隐藏姓名导出后来源与成员仍对应', () => {
  const file = 'synthetic.txt'
  const book = { ...combat(gain, wisdom), file }
  const f = book.fights[0], old = { ...f, mana: undefined }
  assert.equal(manaReport(old).tracked, false)
  assert.equal(manaReport(fight()).tracked, true)
  assert.ok(preferable(f, old))
  const history = combineFiles([{ ...book, fights: [old] }], [{ file, book, fresh: [], reset: false, history: true }])
  assert.ok(history.books[0].fights[0].mana?.length)
  const duplicate = { ...f, id: 'copy', file: 'copy.txt' }
  const copies = [{ file, fights: [old] }, { file: duplicate.file, fights: [duplicate] }]
  assert.equal(foldPulls(copies).find(f.id)?.id, duplicate.id)
  assert.equal(foldPulls(copies, (x) => x === old).find(f.id)?.id, old.id)
  const masked = withoutNames([book])[0].fights[0]
  assert.equal(masked.recorder, undefined)
  assert.equal(manaReport(masked).amount, 1750)
  assert.doesNotMatch(JSON.stringify(masked.mana), /00AA|00BB|Heal-Sun|Mage-Sky/)
  assert.equal(reportLocation([f], '#fight=' + f.started + '&view=mana&member=2')?.who, who)
  assert.equal(reportLocation([f], '#fight=' + f.started + '&view=enemies')?.section, 'enemies')
  assert.equal(reportLocation([f], '#fight=' + f.started + '&view=enemies&member=1'), undefined)
})

test('同种怪按首次命中编号，玩家不进怪物榜，宠物算主人，打盾和即死口径与伤害页一致', () => {
  const f = fight()
  const unit = (id: string, kind: Actor['kind']): Actor => ({ id, name: 'Mirror', kind, samples: [] })
  const first = unit('Creature-0-1-2-3-123-01', 'enemy')
  const second = unit('Creature-0-1-2-3-123-02', 'enemy')
  const player = unit('Player-0-01', 'enemy')
  f.actors.push(first, second, player)
  const hit = (t: number, amount: number, dst: Actor, props?: Partial<LogEvent>): LogEvent => ({
    kind: 'damage', t, src: who, dst: dst.id, spell: 'Fire', damage: who, amount, ...props,
  })
  f.events.push(hit(3, 120, first, { shield: 20 }), hit(4, 100, player), hit(5, 300, second, { src: 'Pet-123' }),
    hit(6, 0, second), hit(7, 0, first, { extra: '即死' }))
  const r = roster(f, false), list = monsterTargets(f, r), single = monsterTargets(f, r, true)
  assert.equal(list.total, damageTargets(f, r).total - 100)
  assert.equal(list.total, single.total)
  assert.deepEqual(list.groups.map((g) => [g.ids.size, g.total, g.hits]), [[2, 420, 3], [1, 300, 1]])
  assert.equal(single.groups.find((g) => g.key === second.id)?.name, 'Mirror #2')
  const profile = teamProfile(f, r, 'damage', list.groups[0])
  assert.deepEqual([profile.total, profile.rows[0].pet, profile.rows[0].shield], [420, 300, 20])
})

test('装备每五秒回蓝和主动效果分列，既不按时间虚增，也不混入团队导入值', () => {
  const f = parseLog([
    line(0, 'ENCOUNTER_START,9010,"Boss",1,5'),
    line(1, 'SPELL_CAST_SUCCESS,' + a + ',' + a + ',17531,"Restore Mana",1'),
    line(50, 'ENCOUNTER_END,9010,"Boss",1,5,1'),
  ].join('\n'), 'gear.txt').fights[0]
  const actor = f.actors.find((x) => x.id === who)!
  actor.gear = Array.from({ length: 19 }, (_, i) => ({ id: i === 15 ? 11932 : 0, ilvl: 60 }))
  f.mana = [{ t: 1, src: who, dst: who, spellId: 17531, spell: 'Restore Mana', amount: 1321, waste: 200 }]
  const report = manaReport(f)
  assert.equal(report.amount, 1321)
  const [member] = report.members
  assert.equal(member.gear[0].mp5, 6)
  assert.equal(member.sources.length, 1)
  assert.equal(member.sources[0].amount, 1321)
  assert.doesNotMatch(manaTransfer(f, roster(f, true), report)!, /11932/)
  const quick = briefData(f, [f], false, false, true, false)
  assert.equal(quick.mana.rows[0].gear[0].mp5, 6)
  assert.equal(quick.mana.rows[0].gear[0].slot, 15)
  assert.doesNotMatch(JSON.stringify(quick.mana), /Player-|Heal-Sun/)
})
