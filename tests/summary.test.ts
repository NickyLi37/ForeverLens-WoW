import assert from 'node:assert/strict'
import test from 'node:test'
import {
  bossDirectory,
  damageTargets,
  bossHealth,
  enemyShields,
  chooseDefault,
  lastBoss,
  groupsFor,
  instanceDirectory,
  reportLocation,
  contribution,
  monsterTargets,
  teamProfile,
} from '../src/summary.ts'
import { strays } from '../src/model.ts'
import { raidName, raidTheme } from '../src/art.ts'
import { roster, summarize, metrics } from '../src/analysis.ts'
import { briefData } from '../src/brief.ts'
import { analyze, defaults } from '../src/insights.ts'
import { playerStats } from '../src/playerStats.ts'
import { snapshot } from '../src/attempts.ts'
import { tips } from '../src/evidence.ts'
import { parseLog } from '../src/parser.ts'
import { raidLog } from './fixture.ts'

const [lost, won] = parseLog(raidLog(20), 'raid.txt').fights
const first = { ...lost, mapId: 2981 }
const kill = { ...won, mapId: 2981 }
const late = { ...first, started: '2026-01-02T00:10:00.000' }
const other = { ...won, mapId: 3052, started: '2025-12-28T12:00:00.000' }
const dungeon = { ...won, mapId: 329, difficulty: 1, started: '2026-01-03T00:00:00.000' }
test('私人复盘可按本地开战时间定位，重复场次或无效页面不跳转', () => {
  const hash = '#fight=' + late.started
  const bookmark = (params: string) => reportLocation([first, late], hash + params)
  assert.deepEqual(bookmark('&view=battle&at=0'), { id: late.id, view: 'battle', time: 0 })
  assert.equal(bookmark('&view=battle&at=1.25')?.time, 1.25)
  assert.equal(bookmark('&view=battle&at=999999')?.time, late.duration)
  for (const at of ['-2', 'NaN', 'Infinity', '', '2s'])
    assert.equal(bookmark('&view=battle&at=' + at)?.time, undefined)
  assert.equal(bookmark('&view=compare&at=9')?.time, undefined)
  assert.equal(bookmark('&view=compare')?.view, 'compare')
  assert.equal(bookmark('&view=night')?.view, 'night')
  const supplies = bookmark('&view=supplies&member=1')
  assert.equal(supplies?.view, 'summary')
  assert.equal(supplies?.section, 'supplies')
  assert.equal(supplies?.who, roster(late, true).team[0].id)
  assert.equal(bookmark('&view=supplies')?.who, undefined)
  for (const input of ['0', '21', '1.5', '1&member=2', 'Player-1', '1&view=battle'])
    assert.equal(bookmark('&view=supplies&member=' + input), undefined)
  assert.equal(bookmark('')?.view, 'summary')
  assert.equal(bookmark('&view=save'), undefined)
  assert.equal(bookmark('&fight=' + late.started), undefined)
  assert.equal(reportLocation([first], hash), undefined)
  assert.equal(reportLocation([late, late], hash), undefined)
})
test('空日志仍列三团本全部首领，灰态条目没有生成任何战斗', () => {
  const raids = instanceDirectory([])
  assert.deepEqual(
    raids.map((r) => [r.zone, r.rows.length, r.wins, r.tried]),
    [
      ['深穴', 9, 0, 0],
      ['海加尔峰', 13, 0, 0],
      ['奥妮克希亚的巢穴', 1, 0, 0],
    ],
  )
  for (const raid of raids) {
    assert.equal(raid.chosen, undefined)
    assert.ok(raid.rows.every((r) => r.state === 'untried' && !r.pulls.length))
  }
  assert.equal(raids[0].rows.at(-1)?.boss?.encounter, 3488)
})
test('按遭遇编号合并别名，多次击杀仅计一个，团灭、日志截断、小怪和未识别记录分开显示', () => {
  const a = { ...first, id: 'a', encounter: 3341, name: '月蚀女祭司' }
  const b = { ...kill, id: 'b', encounter: 0, name: 'Anara Chillwind' }
  const c = { ...late, id: 'c', encounter: 3341, name: '阿娜拉·寒风' }
  const truncated = { ...b, id: 'd', encounter: 3342, result: 'partial' as const }
  const wipe = { ...a, id: 'e', encounter: 3346 }
  const extra = { ...b, id: 'f', name: '未知测试', encounter: 9999 }
  const trash = { ...b, id: 'g', encounter: 3349, result: 'pack' as const }
  const victory = { ...b, id: 'h', encounter: 3341, started: '2026-01-03T02:00:00.000' }
  const all = [c, b, a, truncated, wipe, extra, trash, victory]
  const group = bossDirectory('海加尔峰', all)
  assert.deepEqual(group.rows[4].pulls, [a, b, c, victory])
  assert.equal(group.rows[4].state, 'kill')
  assert.equal(group.rows[5].state, 'partial')
  assert.equal(group.rows[9].state, 'wipe')
  assert.equal(group.rows[12].state, 'untried')
  assert.equal(group.tried, 3)
  assert.equal(group.wins, 1)
  assert.equal(group.chosen, victory)
  assert.deepEqual(
    group.other.map((r) => r.pulls),
    [[extra]],
  )
  assert.equal(group.rows.length, 13)
  assert.equal(all[0], c)
})
test('仅小怪不改变团本分母，地下城仅列本次记录内的首领', () => {
  const pack = { ...other, encounter: 3490, result: 'pack' as const }
  const raid = bossDirectory('深穴', [pack])
  assert.equal(raid.tried, 0)
  assert.equal(raid.chosen, pack)
  const trial = { ...dungeon, encounter: 473, name: '弗雷斯特恩' }
  const result = instanceDirectory([pack, trial])
  assert.equal(result.length, 4)
  assert.deepEqual([result[3].zone, result[3].rows.length, result[3].wins], ['斯坦索姆', 1, 1])
  assert.equal(result[3].rows[0].boss?.encounter, 473)
})
test('首屏优先最近的团本击杀，晚些时候的团灭与小队记录不挤掉击杀场', () => {
  const group = [late, dungeon, first, other, kill]
  assert.equal(chooseDefault(group), kill)
  assert.equal(chooseDefault([late, first]), late)
  assert.equal(chooseDefault([first, dungeon]), dungeon)
  assert.deepEqual(groupsFor(first, group), [[first, kill, late]])
  assert.equal(group[0], late)
})
test('导入后打开最后一场首领战，跳过小怪和一开就重置的场次', () => {
  const pack = { ...kill, id: 'pack', result: 'pack' as const, started: '2026-01-04T10:00:00.000' }
  const reset = { ...late, id: 'reset', duration: 1.2, started: '2026-01-04T09:00:00.000' }
  assert.equal(lastBoss([pack, kill, reset, late, first]), late)
  // Longer than two seconds, and still nobody was hit.
  const slow = { ...reset, id: 'slow', duration: 8, events: [] }
  assert.equal(lastBoss([slow, late, first]), late)
  assert.equal(chooseDefault([slow, late, first]), late)
  assert.equal(lastBoss([first, kill])?.result, 'kill')
  assert.equal(lastBoss([pack, reset]), undefined)
  assert.equal(lastBoss([]), undefined)
})
test('按地图、首领或日志区名切换团本外观，小队不套用团队美术', () => {
  assert.equal(raidName(kill), '海加尔峰')
  assert.equal(raidTheme(other), 'deep')
  assert.equal(raidTheme(dungeon), 'neutral')
  // A record without the number of its map only has the name of the place.
  assert.equal(raidTheme({ ...dungeon, mapId: 0, zone: '海加尔山' }), 'hyjal')
  assert.equal(raidTheme({ ...dungeon, encounter: 1084 }), 'onyxia')
})
test('目录里没有的团本用自己的名字，不因为人数和难度相同归进深穴或海加尔峰', () => {
  const boss = { ...kill, encounter: 9100, name: '新首领', zone: '新团本', mapId: 3100 }
  const [ten, twenty] = [{ ...boss, difficulty: 243, size: 10 }, { ...boss, difficulty: 242, size: 20 }]
  for (const f of [ten, twenty, { ...twenty, result: 'pack' as const, encounter: 0 }, { ...ten, mapId: 0 }])
    assert.deepEqual([raidTheme(f), raidName(f)], ['neutral', '新团本'])
  // The map comes before the name of the place: the mountain around the raid is none.
  assert.deepEqual([raidTheme({ ...ten, mapId: 1, zone: '海加尔山' }), raidName({ ...ten, mapId: 1, zone: '海加尔山' })], ['neutral', '海加尔山'])
  assert.equal(raidTheme({ ...dungeon, zone: '海加尔山' }), 'neutral')
  assert.deepEqual([raidTheme({ ...ten, mapId: 3052, zone: '冬泉谷' }), raidName({ ...ten, mapId: 3052, zone: '冬泉谷' })], ['deep', '深穴'])
  // Only a record that names no place at all is judged by the size.
  const bare = { mapId: undefined, zone: '未知区域' }
  assert.deepEqual([ten, twenty].map((f) => raidName({ ...f, ...bare })), ['深穴', '海加尔峰'])
  // It opens before a dungeon, like every raid, and has no total to be measured against.
  assert.equal(chooseDefault([{ ...ten, started: '2026-01-01T00:00:00.000' }, dungeon])?.zone, '新团本')
  assert.deepEqual(groupsFor(ten, [ten, other, kill]), [[ten]])
  const { raid, rows, wins } = bossDirectory('新团本', [ten, { ...ten, id: 'b', encounter: 9101, name: '第二个', result: 'wipe' }])
  assert.deepEqual([raid, rows.length, wins], [false, 2, 1])
  assert.deepEqual(instanceDirectory([ten]).map((z) => [z.zone, z.wins]), [
    ['深穴', 0], ['海加尔峰', 0], ['奥妮克希亚的巢穴', 0], ['新团本', 1],
  ])
})
test('团队趋势图、分项和全场口径一致，匿名不改变统计，零输出成员仍出现', () => {
  for (const f of [first, kill]) {
    const all = summarize(f)
    for (const m of metrics) {
      const data = teamProfile(f, roster(f, true), m)
      assert.equal(data.rows.length, 20)
      assert.equal(data.total, all.total[m])
      assert.ok(Math.abs(data.buckets.reduce((s, v) => s + v * data.step, 0) - data.total) < 1e-5)
      data.rows.forEach((row, i) => {
        assert.equal(row.total, all.rows.get(row.actor.id)?.[m] || 0)
        if (i > 0) assert.ok(row.total <= data.rows[i - 1].total)
      })
    }
  }
})
test('治疗按有效治疗加护盾排名，有效治疗和秒疗不含护盾，套在敌人身上的不算', () => {
  const [priest, druid, mage] = first.actors.filter((a) => a.kind === 'player').map((a) => a.id)
  const boss = first.actors.find((a) => a.kind === 'boss')!.id
  const cast = (src: string, amount: number, kind: 'heal' | 'absorb', dst = mage) => ({
    t: 3,
    src,
    dst,
    kind,
    amount,
    spell: kind,
    ...(kind === 'heal' ? { heal: src } : {}),
  })
  const f = {
    ...first,
    events: [
      cast(priest, 300, 'heal'),
      cast(priest, 400, 'absorb'),
      cast(druid, 500, 'heal'),
      cast(mage, 900, 'absorb', boss),
    ],
  }
  const r = roster(f, true)
  const data = teamProfile(f, r, 'heal')
  const order = (list: typeof data.rows) => list.slice(0, 3).map((x) => x.actor.id)
  // By effective healing alone the priest would come second.
  assert.deepEqual(order(data.rows), [druid, priest, mage])
  const ranked = [...data.rows].sort((a, b) => contribution(b, 'heal') - contribution(a, 'heal'))
  assert.deepEqual(order(ranked), [priest, druid, mage])
  assert.deepEqual(
    ranked.slice(0, 3).map((x) => [x.total, x.shield, contribution(x, 'heal')]),
    [
      [300, 400, 700],
      [500, 0, 500],
      [0, 0, 0],
    ],
  )
  assert.equal(data.total, 800)
  // The quick review puts the healers in the same order.
  const { team, totals } = briefData(f, [f], false, false, true, false)
  const quick = [...team].sort((a, b) => b.values.heal - a.values.heal)
  assert.deepEqual(quick.slice(0, 3).map((x) => r.team[x.member].id), [priest, druid, mage])
  assert.deepEqual([quick[0].values.heal, totals.heal], [700, 1200])
  // Elsewhere the field means something else: the part an enemy shield took is in the total.
  assert.equal(contribution({ total: 500, shield: 200 }, 'damage'), 500)
})
test('瞬间重置与末帧命中均只计一次', () => {
  const actor = roster(kill, false).team[0]
  const event = kill.events.find((e) => e.damage)!
  for (const duration of [0, 0.75, 200]) {
    const f = {
      ...kill,
      duration,
      events: [{ ...event, t: duration, amount: 355, damage: actor.id }],
    }
    const data = teamProfile(f, roster(f, false), 'damage')
    assert.equal(data.total, 355)
    assert.ok(data.buckets.every(Number.isFinite))
    assert.ok(Math.abs(data.buckets.at(-1)! * data.step - 355) < 0.000001)
  }
})

test('多次召唤按 NPC 归组，分目标占比和曲线使用同一批归属伤害', () => {
  const boss = first.actors.find((a) => a.kind === 'boss')!
  const person = first.actors.find((a) => a.kind === 'player')!
  const spirits = ['1', '2'].map((key) => ({
    ...boss,
    kind: 'enemy' as const,
    id: 'Creature-0-1-2-3-321-' + key,
  }))
  const strike = first.events.find((e) => e.damage)!
  const f = {
    ...first,
    actors: [...first.actors, ...spirits],
    events: [
      { ...strike, t: 2, dst: boss.id, amount: 600 },
      ...spirits.map((s, i) => ({
        ...strike,
        src: 'pet',
        t: 3 + i,
        dst: s.id,
        amount: 30,
        damage: person.id,
      })),
    ],
  }
  const r = roster(f, true)
  const { total, groups } = damageTargets(f, r)
  assert.equal(total, 660)
  assert.equal(groups.length, 2)
  assert.equal(groups[1].ids.size, 2)
  const filtered = teamProfile(f, r, 'damage', groups[1])
  assert.equal(filtered.rows[0].actor.id, person.id)
  assert.equal(filtered.rows[0].pet, 60)
  assert.equal(filtered.total, 60)
  assert.equal(filtered.duration, first.duration)
  assert.ok(Math.abs(filtered.buckets.reduce((a, b) => a + b, 0) * filtered.step - 60) < 0.01)
  assert.equal(bossHealth(f, r).damage, 600)
})

test('没有主人的宠物单列一行，计入团队合计、怪物承伤和首领伤害，没有数据时不出现', () => {
  const boss = first.actors.find((a) => a.kind === 'boss')!.id
  const strike = first.events.find((e) => e.damage)!
  const f = {
    ...first,
    actors: [
      ...first.actors,
      { id: 'Pet-7', name: '旺财', kind: 'pet' as const, owner: strays, samples: [] },
      { id: strays, name: '未归属宠物', kind: 'pet' as const, samples: [] },
    ],
    events: [
      { ...strike, t: 2, dst: boss, amount: 600 },
      { ...strike, t: 3, dst: boss, src: 'Pet-7', damage: strays, amount: 90 },
    ],
  }
  for (const hidden of [false, true]) {
    const r = roster(f, hidden)
    assert.equal(r.name(strays), '未归属宠物')
    const profile = teamProfile(f, r, 'damage')
    assert.equal(profile.total, 690)
    assert.deepEqual(
      profile.rows.filter((row) => row.total).map((row) => [row.actor.id, row.total, row.boss]),
      [[strike.damage, 600, 600], [strays, 90, 90]],
    )
    assert.equal(monsterTargets(f, r).total, 690)
    assert.equal(bossHealth(f, r).damage, 690)
    assert.equal(teamProfile(f, r, 'heal').rows.length, r.team.length)
  }
})

test('同名不同种的怪物连续编号，合并时附上 NPC 编号', () => {
  const boss = first.actors.find((a) => a.kind === 'boss')!
  const strike = first.events.find((e) => e.damage)!
  const whelps = ['321-1', '321-2', '322-1'].map((key) => ({
    ...boss,
    kind: 'enemy' as const,
    name: '雏龙',
    id: 'Creature-0-1-2-3-' + key,
  }))
  const f = {
    ...first,
    actors: [...first.actors, ...whelps],
    events: [
      { ...strike, t: 1, dst: boss.id, amount: 500 },
      ...whelps.map((w, i) => ({ ...strike, t: 2 + i, dst: w.id, amount: 90 - i })),
    ],
  }
  const r = roster(f, false)
  const names = (individual: boolean) => monsterTargets(f, r, individual).groups.map((g) => g.name)
  assert.deepEqual(names(true), [boss.name + ' #1', '雏龙 #1', '雏龙 #2', '雏龙 #3'])
  assert.deepEqual(names(false), [boss.name, '雏龙 · NPC 321', '雏龙 · NPC 322'])
})

test('全额吸收的攻击计一次命中，即死只留事件证据，各视图的次数与有效量一致', () => {
  const strike = first.events.find((e) => e.damage)!
  const f = {
    ...first,
    events: [
      { ...strike, t: 0, amount: 0, crit: true },
      { ...strike, t: 1, amount: 250, crit: false },
      { ...strike, t: 2, amount: 0, crit: false, extra: '即死' },
    ],
  }
  const r = roster(f, true)
  const [target] = damageTargets(f, r).groups
  const profile = teamProfile(f, r, 'damage', target)
  const insight = analyze(f, r, defaults(f))
  const member = playerStats(f, r, strike.damage!, 'damage', [0, f.duration], 'skill')
  assert.equal(target.first, 0)
  assert.equal(target.total, 250)
  assert.equal(target.hits, 2)
  assert.equal(profile.rows[0].hits, target.hits)
  assert.equal(profile.rows[0].crits, 1)
  assert.equal(insight.total.hits, member.count)
  assert.equal(insight.total.crit, member.crit)
  assert.equal(insight.total.value, profile.total)
  assert.equal(member.entries.length, 3)
})

test('敌方护盾逐个列出时长、是否打破与贡献，打盾计入成员伤害但不算首领掉血', () => {
  const boss = first.actors.find((a) => a.kind === 'boss')!.id
  const strike = first.events.find((e) => e.damage)!
  const [one, two] = first.actors.filter((a) => a.kind === 'player').map((a) => a.id)
  const ward = { src: boss, dst: boss, spell: '护盾', spellId: 77, aura: 'buff' as const }
  const blow = (t: number, who: string, amount: number, shield = amount) => ({
    ...strike,
    t,
    src: who,
    damage: who,
    dst: boss,
    amount,
    crit: false,
    ...(shield ? { shield, extra: '护盾', extraId: 77 } : {}),
  })
  const f = {
    ...first,
    events: [
      { ...ward, t: 5, kind: 'buff' as const },
      blow(6, one, 60),
      blow(7, two, 30),
      // The blow that breaks the shield still hits for the rest.
      blow(8, one, 120, 90),
      { ...ward, t: 8, kind: 'remove' as const },
      blow(9, two, 200, 0),
      { ...ward, t: 20, kind: 'buff' as const },
      blow(22, two, 25),
    ],
  }
  const r = roster(f, true)
  assert.deepEqual(
    enemyShields(f, r).map((s) => [s.spell, s.first, s.last, s.broken, s.total, s.by]),
    [
      ['护盾', 5, 8, true, 180, [[one, 150], [two, 30]]],
      ['护盾', 20, f.duration, false, 25, [[two, 25]]],
    ],
  )
  assert.equal(damageTargets(f, r).total, 435)
  assert.equal(bossHealth(f, r).damage, 230)
  const profile = teamProfile(f, r, 'damage')
  assert.equal(profile.total, 435)
  assert.deepEqual(
    profile.rows.slice(0, 2).map((row) => [row.actor.id, row.total, row.boss, row.shield]),
    // What the shield took is output, but the boss lost no health to it.
    [[two, 255, 200, 55], [one, 180, 30, 150]],
  )
  assert.equal(profile.rows.reduce((n, row) => n + row.boss, 0), bossHealth(f, r).damage)
  assert.equal(playerStats(f, r, one, 'damage', [0, f.duration], 'skill').rows[0].shield, 150)
  assert.equal(analyze(f, r, defaults(f)).total.shield, 205)
  const { stats } = snapshot(f, f.duration, true)
  assert.deepEqual([stats.damage, stats.shield, stats.bossDamage], [435, 205, 230])
  assert.match(tips(f, {}, r.name(one) + ' 打了多少伤害'), /合计 180，2 次，峰值 120，其中打盾 150/)

  // A report saved before 1.0.2 has the shield's own caster on an absorb row.
  const old = {
    ...f,
    events: f.events.map((e) =>
      'shield' in e
        ? { ...ward, t: e.t, kind: 'absorb' as const, amount: e.shield, extra: strike.spell }
        : e,
    ),
  }
  assert.deepEqual(enemyShields(old, r), [])
  assert.ok(teamProfile(old, r, 'damage').rows.every((row) => !row.shield))
  assert.doesNotMatch(tips(old, {}, r.name(two) + ' 打了多少伤害'), /打盾/)
})

test('护盾打没打破以日志写的剩余量为准，开打前就有的护盾标明起点不详', () => {
  const boss = first.actors.find((a) => a.kind === 'boss')!.id
  const strike = first.events.find((e) => e.damage)!
  const [one, two] = first.actors.filter((a) => a.kind === 'player').map((a) => a.id)
  type Row = (typeof first.events)[number]
  const ward = (t: number, kind: 'buff' | 'remove', left?: number, spellId = 77): Row => ({
    t,
    kind,
    aura: 'buff',
    src: boss,
    dst: boss,
    spell: '护盾' + spellId,
    spellId,
    ...(left === undefined ? {} : { left }),
  })
  const blow = (t: number, amount: number, shield = amount, spellId = 77, who = one): Row => ({
    ...strike,
    t,
    src: who,
    damage: who,
    dst: boss,
    amount,
    crit: false,
    shield,
    extra: '护盾' + spellId,
    extraId: spellId,
  })
  const list = (...events: Row[]) => {
    const f = { ...first, events }
    return enemyShields(f, roster(f, true)).map((s) => [
      s.spellId,
      s.first,
      s.last,
      s.missingStart,
      s.broken,
      s.total,
    ])
  }
  // The last blow takes exactly what was left, so nothing goes through.
  assert.deepEqual(list(ward(5, 'buff'), blow(6, 600), blow(8, 400), ward(8, 'remove', 0)), [
    [77, 5, 8, false, true, 1000],
  ])
  // A second shield takes the rest of the blow that breaks the first one.
  assert.deepEqual(
    list(
      ward(5, 'buff'),
      ward(5, 'buff', undefined, 78),
      blow(6, 600),
      blow(8, 400),
      blow(8, 50, 50, 78),
      ward(8, 'remove', 0),
      ward(12, 'remove', 950, 78),
    ),
    [
      [77, 5, 8, false, true, 1000],
      [78, 5, 12, false, false, 50],
    ],
  )
  // A shield that runs out while the raid is hitting it was not broken.
  assert.deepEqual(list(ward(5, 'buff'), blow(6, 600), blow(35, 50), ward(35, 'remove', 350)), [
    [77, 5, 35, false, false, 650],
  ])
  // Nor was one that takes only a share of every blow.
  assert.deepEqual(list(ward(5, 'buff'), blow(35, 100, 50), ward(35, 'remove', 950)), [
    [77, 5, 35, false, false, 50],
  ])
  // Some shields come without that figure. Then only a blow that goes through tells.
  assert.deepEqual(list(ward(5, 'buff'), blow(35, 50), ward(35, 'remove')), [
    [77, 5, 35, false, false, 50],
  ])
  // Up since before the pull: the log has its removal, or nothing but the hits it took.
  assert.deepEqual(list(blow(3, 60), blow(20, 40), ward(20, 'remove', 0)), [
    [77, 0, 20, true, true, 100],
  ])
  assert.deepEqual(
    list(blow(3, 60), blow(4, 20, 20, 77, two), ward(6, 'buff', undefined, 78), blow(7, 5, 5, 78)),
    [
      [77, 0, first.duration, true, false, 80],
      [78, 6, first.duration, false, false, 5],
    ],
  )
})
