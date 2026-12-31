// Reports exported without names. Generated logs only, no real player or realm.
import assert from 'node:assert/strict'
import test from 'node:test'
import { exampleBattle } from '../demo.mjs'
import { raidLog } from './fixture.ts'
import { dayOf, roster, summarize } from '../src/analysis.ts'
import { candidates, compareAttempts } from '../src/attempts.ts'
import { spansFor } from '../src/auras.ts'
import { memberLoadout } from '../src/loadout.ts'
import { preferences } from '../src/locale.ts'
import { mapOptions } from '../src/maps.ts'
import type { Fight } from '../src/model.ts'
import { withoutNames } from '../src/nameless.ts'
import { attemptsTonight, nightReport, nights, nightText } from '../src/night.ts'
import { parseLog } from '../src/parser.ts'
import { fightPhases } from '../src/phases.ts'
import { coaching, type Notebook } from '../src/reviewMetrics.ts'
import { reviewFight } from '../src/reviewRules.ts'
import { firstTankLosses, ravenHistory, sonyaReport } from '../src/sonya.ts'
import type { Book } from '../src/storage.ts'
import { bossHealth, damageTargets, groupsFor } from '../src/summary.ts'
import { teamSupplies } from '../src/supplies.ts'

// The second raid is a week later, with trash in between and a break in the recording.
const me = 'Player-9001-00000001,"同名-测试甲-PvP-CN",0x511,0x80000000'
const guard = 'Player-9001-00000004,"队员4-测试甲-PvP-CN",0x514,0x80000000'
const beast = 'Creature-0-9000-9901-10001-93000-00000000DD,"模拟小怪",0x10a48,0x80000000'
const passer = 'Player-9002-0000ABCD,"路过-测试丙-PvE-CN",0x548,0x80000000'
const theirPet = 'Pet-0-9000-9901-10001-92001-00000000CC,"旺财大王",0x1148,0x80000000'
const strike = (target: string, amount: number) =>
  `SPELL_DAMAGE,${me},${target},90001,"测试射线",0x40,${amount},${amount},-1,64,0,0,0,nil,nil,nil,ST`
const swing = `SWING_DAMAGE,${beast},${guard},35,47,-1,1,0,0,0,nil,nil,nil`
const trash = [
  '00:10:00.0008  ' + strike(theirPet, 900),
  '00:10:01.0008  ' + swing,
  '00:10:02.0008  ' + strike(passer, 100),
  '00:10:04.0008  ' + strike(theirPet, 900),
  '00:10:06.0008  ' + strike(passer, 100),
  '02:30:00.0008  COMBAT_LOG_VERSION,22,ADVANCED_LOG_ENABLED,1,BUILD_VERSION,1.60.1,PROJECT_ID,18',
].map((row) => '01/09/2026 ' + row)
const later = raidLog(20).replaceAll('01/02/2026', '01/09/2026').replaceAll('01/01/2026', '01/08/2026')
const logs = {
  'WoWCombatLog-010126_235945.txt': raidLog(20),
  'WoWCombatLog-010226_000056.txt': [later, ...trash].join('\r\n'),
  'demo.txt': exampleBattle(),
}
const books: Book[] = Object.entries(logs).map(([file, text]) => ({ file, ...parseLog(text, file) }))
books[1].warnings.push('同名-测试甲-PvP-CN 的记录不完整，请核对 队员3-测试甲')
const raw = Object.values(logs).join('\n')
const fightsOf = (list: Book[]) => list.flatMap((b) => b.fights)
const plain = withoutNames(books)
const pairs = fightsOf(books).map((f, i) => [f, fightsOf(plain)[i]] as const)

/** Same structure and numbers. Texts may be replaced, but one text always by the same other one. */
function alike(before: unknown, after: unknown, note: string) {
  const swapped = new Map<string, string>()
  const origin = new Map<string, string>()
  const seen = new Set<object>()
  function walk(a: unknown, b: unknown, path: string) {
    if (typeof a === 'string' && typeof b === 'string') {
      // The log spells one member with and without the realm.
      const person = a.replace(/-Pv[PE]-CN$/, '')
      assert.equal(swapped.get(a) ?? b, b, path)
      assert.equal(origin.get(b) ?? person, person, path)
      swapped.set(a, b)
      origin.set(b, person)
      return
    }
    if (a && b && typeof a === 'object' && typeof b === 'object') {
      if (seen.has(a)) return
      seen.add(a)
      if (a instanceof Map || a instanceof Set) return walk([...a], [...(b as Set<unknown>)], path)
      // The local recorder identifies the owner even after names are replaced. A fight leaves him
      // out, and so the roster that marks him in the lists knows nobody.
      const told = 'recorder' in a && 'actors' in a && ('events' in a || 'team' in a)
      if (told) assert.equal((b as { recorder?: string }).recorder, undefined, path)
      const apart = (key: string) => !told || key !== 'recorder'
      const keys = Object.keys(a).filter(apart)
      assert.deepEqual(Object.keys(b).filter(apart), keys, path)
      for (const key of keys) walk(a[key as never], b[key as never], path + '.' + key)
      return
    }
    if (typeof a !== 'function') assert.equal(b, a, path)
  }
  walk(before, after, note)
}

test('不含姓名的版本不留角色名、服务器、宠物名、编号、文件名和日期', () => {
  const text = JSON.stringify(plain)
  const units = raw.match(/(?:Player|Pet|Creature|Vehicle|GameObject)-[\dA-F-]+/g)!
  const people = [...raw.matchAll(/Player-[^,]+,"([^"]+)"/g)].map((m) => m[1])
  const secrets = new Set([
    ...Object.keys(logs),
    '010126_235945',
    ...units,
    ...units.filter((id) => !id.startsWith('Player-9900-')).map((id) => id.split('-').at(-1)!),
    ...people.flatMap((name) => [name, ...name.split('-').slice(0, 3)]),
    '模拟宠物',
    '旺财大王',
    ...fightsOf(books).flatMap((f) => [f.started, f.started.slice(0, 10), f.id]),
    '2026-',
  ])
  assert.ok(secrets.size > 100)
  // The check itself works: the report with names holds nearly all of them.
  const original = JSON.stringify(books)
  assert.ok([...secrets].filter((s) => original.includes(s)).length > 100)
  assert.deepEqual([...secrets].filter((s) => text.includes(s)), [])
  assert.deepEqual(plain[1].warnings, ['输出 01 的记录不完整，请核对 输出 03'])
  assert.deepEqual(plain.map((b) => b.file), ['日志 1', '日志 2', '日志 3'])
})

test('同一名队员在每场战斗、每份日志里都是同一个代号，两人同名也分得开', () => {
  const codes = new Map<string, string>()
  for (const [f, g] of pairs)
    f.actors.forEach(({ id }, i) => {
      if (!id.startsWith('Player-') && !id.startsWith('Pet-')) return
      assert.equal(codes.get(id) ?? g.actors[i].name, g.actors[i].name)
      codes.set(id, g.actors[i].name)
    })
  assert.equal(new Set(codes.values()).size, codes.size)
  assert.equal(codes.get('Player-9001-00000001'), '输出 01')
  assert.equal(codes.get('Player-9002-00000002'), '输出 02')
  assert.equal(codes.get('Player-9002-0000ABCD'), '其他玩家 1')
  // Whoever the enemy swings at is a tank, whoever heals more than they hit is a healer.
  assert.equal(codes.get('Player-9001-00000004'), '坦克 04')
  assert.match([...codes.values()].join(' '), /治疗 \d\d/)
  // Trash is named after its main target, but never after a player. Here it is a stranger.
  const packs = pairs.filter(([f]) => f.result === 'pack')
  assert.deepEqual(packs.map(([f, g]) => [f.name, g.name]), [['其他玩家', '其他玩家']])
  // Exporting the opened report again changes nothing.
  assert.deepEqual(withoutNames(plain), plain)
})

test('时间从第一场战斗起算，间隔不变', () => {
  const time = (s: string) => Date.parse(s + 'Z')
  const [first] = pairs.map(([f]) => f.started).sort()
  for (const [f, g] of pairs)
    assert.equal(time(g.started) - Date.UTC(2000, 0, 1), time(f.started) - time(first))
  const [gap] = plain[1].gaps!
  assert.equal(time(gap.to) - time(gap.from), time(books[1].gaps![0].to) - time(books[1].gaps![0].from))
  assert.equal(dayOf(plain[0].fights[0].started), '第 1 天')
  assert.equal(dayOf(plain[1].fights[0].started, 5), '第 8 天')
  assert.equal(dayOf('2001-01-02T20:00:00.000'), '第 368 天')
  assert.equal(dayOf(books[0].fights[0].started), '2026-01-01')
  assert.equal(dayOf(books[0].fights[0].started, 5), '01-01')
})

test('打开不含姓名的报告，追加日志后再导出，追加的日志也不留日期', () => {
  const time = (s: string) => Date.parse(s + 'Z')
  // The exported page reads its report back and puts picked files after it. This one
  // ends with a break that lasts until its second day.
  const [gap] = books[1].gaps!
  const report = { ...books[1], gaps: [{ ...gap, to: '2026-01-10T02:30:00.000' }] }
  const opened: Book[] = JSON.parse(JSON.stringify(withoutNames([report])))
  const added = [books[0], books[2]]
  const again = withoutNames([...opened, ...added])
  assert.equal(JSON.stringify(again).includes('2026-'), false)
  assert.deepEqual(again.slice(0, 1), opened)
  // Nobody can tell how much later the added logs are. They begin on the next day.
  assert.equal(opened[0].gaps![0].to, '2000-01-02T02:30:15.000')
  assert.equal(again[1].fights[0].started, '2000-01-03T00:00:00.000')
  const [before, after] = [added, again.slice(1)].map((list) => fightsOf(list).map((f) => time(f.started)))
  assert.deepEqual(after.map((t) => t - after[0]), before.map((t) => t - before[0]))
})

test('日志一直写到最后一场战斗的第二天，再次导出也不变', () => {
  const recordings = [{ from: '2026-01-01T23:50:00.000', to: '2026-01-03T00:10:00.000' }]
  const once = withoutNames([{ ...books[0], recordings }])
  assert.deepEqual(withoutNames(once), once)
})

test('回放、装备、消耗品、复核和多场对比与原报告一致', () => {
  const view = (f: Fight, all: Fight[]) => {
    const r = roster(f, false)
    const data = reviewFight(f, r)
    // Rule on every finding, as someone reading the exported file can.
    const rulings: Notebook = new WeakMap([
      [f, Object.fromEntries(data.issues.map((_, i) => [i, { assigned: r.team[1]?.id, verdict: 'confirmed' as const }]))],
    ])
    const { reference, list } = candidates(f, all)
    const tonight = attemptsTonight(f, all, new Map())
    return {
      names: f.actors.map((a) => r.name(a.id)),
      pulls: groupsFor(f, all),
      totals: summarize(f),
      targets: damageTargets(f, r),
      health: bossHealth(f, r),
      phases: fightPhases(f),
      map: mapOptions(f),
      auras: spansFor(f),
      supplies: teamSupplies(f),
      loadout: f.actors.map(memberLoadout),
      review: coaching(f, all, data, rulings),
      list,
      compare: reference && compareAttempts(f, reference, true, false),
      sonya: sonyaReport(f) && [sonyaReport(f), ravenHistory(tonight, f), firstTankLosses(tonight)],
    }
  }
  const [all, copies] = [fightsOf(books), fightsOf(plain)]
  assert.ok(all.some((f) => !!f.recorder))
  assert.ok(copies.every((f) => !Object.hasOwn(f, 'recorder')))
  let ruled = 0
  for (const [i, [f, g]] of pairs.entries()) {
    // Phases and mechanics are recognized by the unit type and the NPC number in an ID.
    for (const [n, { id }] of f.actors.entries()) {
      const [was, is] = [id.split('-'), g.actors[n].id.split('-')]
      assert.equal(is[0], was[0])
      if (was[0] === 'Creature') assert.equal(is[5], was[5])
    }
    const [a, b] = [view(f, all), view(g, copies)]
    alike(a, b, f.name + ' ' + i)
    ruled += b.review.totals.confirmed
  }
  assert.ok(ruled > 0)
  assert.ok(fightsOf(plain).some((f) => f.actors.some((a) => a.gear?.length && a.talents?.length)))
})

test('记录者只在显示姓名时有标签，不含姓名的版本里没有', () => {
  const [all, copies] = [fightsOf(books), fightsOf(plain)]
  const f = all.find((f) => f.recorder)!
  assert.equal(roster(f, false).recorder, f.recorder)
  assert.equal(roster(f, true).recorder, undefined)
  for (const copy of copies) assert.equal(roster(copy, false).recorder, undefined)
})

test('代号使用导出时的语言', () => {
  try {
    const named = (locale: 'en' | 'zh-TW') => {
      preferences(locale, true)
      const out = withoutNames(books)
      return [out[0].file, ...new Set(fightsOf(out).flatMap((f) => f.actors)
        .filter((a) => /^(?:Player|Pet)-/.test(a.id)).map((a) => a.name.replace(/ \d+$/, '')))]
    }
    assert.deepEqual(named('en').sort(), ['Damage', 'Healer', 'Log 1', 'Other player', 'Pet', 'Tank'])
    assert.equal(dayOf(plain[1].fights[0].started), 'Day 8')
    assert.deepEqual(named('zh-TW').sort(), ['傷害輸出', '其他玩家', '召喚物', '坦克', '治療', '記錄檔 1'].sort())
  } finally {
    preferences('zh-CN', true)
  }
})

test('「今日总结」把不含姓名的战报写成第几天，数字不变', () => {
  // The second raid is a copy of the first. With the same spawns both would count as one.
  const spawns = (text: string) => text.replaceAll('-10001-', '-10002-')
  const raids = books.map((b, i): Book => (i === 1 ? JSON.parse(spawns(JSON.stringify(b))) : b))
  const [before, after] = [raids, withoutNames(raids)].map((list) => nights(list).map(nightReport))
  const figures = (list: typeof before) =>
    list.map(({ pulls, parts, causes }) => [pulls.length, parts.map((p) => p.percent), causes])
  assert.deepEqual(figures(after), figures(before))
  const days = (locale: 'zh-CN' | 'en') =>
    after.map((night) => nightText(night, locale).split(' · ')[0])
  assert.deepEqual(before.map((night) => night.date), ['2026-01-08', '2026-01-03', '2026-01-01'])
  // As the banner of their first pulls has it.
  assert.deepEqual(days('zh-CN'), after.map((night) => dayOf(night.pulls[0].started)))
  assert.deepEqual(days('zh-CN'), ['第 8 天', '第 2 天', '第 1 天'])
  assert.equal(days('en').at(-1), 'Day 1')
})
