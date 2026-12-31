import test from 'node:test'
import assert from 'node:assert/strict'
import { roster } from '../src/analysis.ts'
import { guideFor, guides } from '../src/guidebook.ts'
import { preferences } from '../src/locale.ts'
import {
  adviceCard,
  adviceFor,
  adviceSources,
  adviceText,
  cardFor,
  meleeNote,
  ruleCard,
  type Cause,
  type Finding,
} from '../src/reviewRules.ts'
import type { Actor, EventKind, Fight, LogEvent } from '../src/model.ts'

const log = (t: number, kind: EventKind, spellId: number, spell = 'Test ' + spellId): LogEvent => ({
  t,
  kind,
  spellId,
  src: 'boss',
  dst: 'a',
  amount: 400,
  spell,
})
const fight = (encounter: number): Fight => ({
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
  actors: [],
  events: [],
  advanced: true,
})
const finding = (kind: Cause, event: LogEvent, evidence = [event]): Finding => ({
  kind,
  event,
  affected: [],
  evidence,
  hits: [],
  deaths: [],
})
/** A death whose last hit, a moment earlier, was `spell`. */
const killedBy = (spell: number, name?: string) => {
  const hit = log(10, 'damage', spell, name)
  return finding('death', { ...log(10.4, 'death', 0, '死亡'), amount: 0 }, [hit])
}
const card = (encounter: number, name: string) => {
  const found = guideFor(encounter)?.mechanics?.find((m) => m.name[1] === name)
  assert.ok(found, 'guide card ' + name + ' in ' + encounter)
  return found
}

// Spells whose encounter has no guide card for them. Only these keep advice written in the
// review rules; adding a card for one of them must move it off this list.
const literal = [8398, 15493, 17274, 21868, 1271394]

test('每条有专门建议的技能要么引用技能卡，要么在无卡清单里，不会两处各写一份', () => {
  const rows = adviceSources()
  assert.ok(rows.length >= 26)
  for (const row of rows) {
    const where = row.label + ' #' + row.spell + ' @' + row.fight
    assert.notEqual(!!row.card, !!row.literal, where + ' needs a card or its own text, not both')
    if (guideFor(row.fight)?.mechanics?.length) assert.ok(row.card, where + ' must quote a card')
    if (row.literal) {
      assert.ok(row.literal[0] && row.literal[1], where)
      assert.equal(guideFor(row.fight)?.mechanics, undefined, where)
    }
  }
  assert.deepEqual(
    rows
      .filter((row) => row.literal)
      .map((row) => row.spell)
      .sort((a, b) => a - b),
    literal,
  )
  // Every raid encounter the rules know is answered from the guide.
  assert.deepEqual(
    [...new Set(rows.filter((row) => row.card).map((row) => row.fight))].sort((a, b) => a - b),
    [
      1084, 3337, 3339, 3340, 3341, 3344, 3345, 3346, 3349, 3483, 3484, 3485, 3487, 3489, 3490,
      3491,
    ],
  )
})

test('建议逐字引用技能卡的应对，中英文一致，并指向图鉴里的那张卡', () => {
  const cases: [Cause, number, number, string][] = [
    ['position', 3341, 1294728, 'Starfall'],
    ['position', 3487, 1297898, 'Inexorable Advance'],
    ['position', 3487, 1297905, 'Inexorable Advance'],
    ['position', 3490, 1305343, 'Shadow Barrage'],
    ['position', 3339, 1313148, 'Chaos Brand'],
    ['position', 1084, 15847, 'Tail Sweep'],
    ['position', 3349, 1269532, 'Assimilation'],
    ['position', 3349, 1269877, 'Savage Slam'],
    ['dispel', 3349, 1269624, 'Malignancy'],
    ['raid', 1084, 18435, 'Flame Breath'],
    ['dispel', 3344, 1258971, 'Mycosis'],
    ['dispel', 3341, 1271351, 'Lunar Mark'],
    ['dispel', 3341, 1271352, 'Umbral Mark'],
    ['dispel', 3346, 1289435, 'Tortured Mind'],
    ['interrupt', 3346, 1269546, 'Shriek'],
    ['spread', 3346, 1269557, 'Soul Rip'],
    ['spread', 3345, 1298630, 'Reeking Miasma'],
    ['raid', 3487, 1297881, 'Arcane Orb'],
  ]
  for (const [kind, encounter, spell, name] of cases) {
    const f = fight(encounter)
    const issue = finding(kind, log(10, kind === 'interrupt' ? 'cast' : 'damage', spell))
    const expected = card(encounter, name)
    assert.equal(adviceFor(issue, f, false), expected.how[0], name)
    assert.equal(adviceFor(issue, f, true), expected.how[1], name)
    const source = adviceCard(issue, f)
    assert.deepEqual(source?.name, expected.name)
    assert.equal(source?.encounter, encounter)
    assert.equal(guideFor(encounter)!.mechanics![source!.index], expected)
  }
  // The rule tables agree with what the review shows, spell by spell.
  for (const row of adviceSources()) {
    if (!row.card) continue
    const issue =
      row.kind === 'death'
        ? killedBy(row.spell)
        : finding(row.kind, log(10, row.kind === 'interrupt' ? 'cast' : 'damage', row.spell))
    assert.equal(adviceFor(issue, fight(row.fight), false), row.card.how[0], row.label)
    assert.equal(adviceFor(issue, fight(row.fight), true), row.card.how[1], row.label)
  }
})

test('邪能火焰的卡写给带烙印的坦克，其他踩火的人得到自己的提醒', () => {
  const f = fight(3339)
  const step = log(12, 'damage', 1313148, '邪能火焰')
  const how = card(3339, 'Chaos Brand').how
  const other = { ...finding('position', step), focus: 'a' }
  assert.match(adviceFor(other, f, false), /绕着走，踩到马上出来/)
  assert.match(adviceFor(other, f, true), /step out at once/)
  assert.equal(adviceCard(other, f), undefined)
  for (const brand of [1290793, 1290792]) {
    const tank = finding('position', step, [log(10, 'debuff', brand), step])
    assert.equal(adviceFor({ ...tank, focus: 'a' }, f, false), how[0])
    assert.equal(adviceFor({ ...tank, focus: 'a' }, f, true), how[1])
  }
  // Without a member in view, the card speaks to the tank and to everyone else.
  assert.equal(adviceFor(finding('position', step), f, false), how[0])

  // A death in the fire is told apart the same way.
  const dead = killedBy(1313148)
  const after = (...events: LogEvent[]) => ({
    ...f,
    events: [...events, ...dead.evidence, dead.event],
  })
  for (const pull of [after(), after(log(2, 'debuff', 1290793), log(6, 'remove', 1290793))]) {
    assert.match(adviceFor(dead, pull, false), /绕着走，踩到马上出来/)
    assert.match(adviceFor(dead, pull, true), /step out at once/)
    assert.equal(adviceCard(dead, pull), undefined)
  }
  for (const brand of [1290793, 1290792]) {
    const on = log(8, 'debuff', brand)
    assert.equal(adviceFor(dead, after(on), false), how[0])
    // Dying takes the brand off, now and then just before the lethal tick.
    assert.equal(adviceFor(dead, after(on, log(9.999, 'remove', brand)), true), how[1])
    assert.equal(adviceCard(dead, after(on))?.name[1], 'Chaos Brand')
  }
})

test('致命一击按同一张卡给建议，只有两条判读说明保留在复盘规则里', () => {
  for (const [encounter, spell, name] of [
    [3339, 1291088, 'Boulder Toss'],
    [3339, 1291152, 'Prismatic Aegis'],
    [3491, 1304936, 'Furious Smash'],
    [3344, 1258971, 'Mycosis'],
    [3346, 1269546, 'Shriek'],
  ] as const) {
    const issue = killedBy(spell)
    assert.equal(adviceFor(issue, fight(encounter), false), card(encounter, name).how[0])
    assert.equal(adviceCard(issue, fight(encounter))?.name[1], name)
  }
  // Raid-wide tick and damage on application: the card answers something else.
  const tick = killedBy(1293002)
  assert.equal(cardFor(3490, 1293002)?.card.name[1], 'Shadow Barrage')
  assert.match(adviceFor(tick, fight(3490), false), /暗影渐深/)
  assert.match(adviceFor(tick, fight(3490), true), /Deepening Shadows/)
  assert.equal(adviceCard(tick, fight(3490)), undefined)
  const curse = killedBy(1289435)
  assert.match(adviceFor(curse, fight(3346), false), /不能据此断定漏驱/)
  assert.match(adviceFor(curse, fight(3346), true), /does not establish a missed decurse/)
  assert.equal(adviceCard(curse, fight(3346)), undefined)
  // Outside its encounter, a stale hit or a melee swing quotes nothing.
  assert.equal(adviceCard(killedBy(1291088), fight(3341)), undefined)
  const stale = finding('death', { ...log(20, 'death', 0), amount: 0 }, [
    log(10, 'damage', 1291088),
  ])
  assert.equal(adviceCard(stale, fight(3339)), undefined)
  const melee = killedBy(0, '近战攻击')
  assert.equal(adviceFor(melee, fight(3339), false), '')
  assert.equal(adviceCard(melee, fight(3339)), undefined)
})

test('图鉴里有技能卡的致命一击，每一个都引用那张卡的应对', () => {
  let cards = 0
  for (const [encounter, guide] of Object.entries(guides))
    for (const m of guide.mechanics ?? [])
      for (const spell of m.ids ?? []) {
        // Two notes on how to read the death, and the fire for whoever is not branded.
        if ([1293002, 1289435, 1313148].includes(spell)) continue
        const issue = killedBy(spell)
        const where = m.name[1] + ' #' + spell + ' @' + encounter
        assert.equal(adviceFor(issue, fight(+encounter), false), m.how[0], where)
        assert.equal(adviceFor(issue, fight(+encounter), true), m.how[1], where)
        assert.deepEqual(adviceCard(issue, fight(+encounter))?.name, m.name, where)
        cards++
      }
  assert.ok(cards > 200, cards + ' cards')
})

test('死于近战写明首领从何时起攻击他、此前攻击谁、身上还有几层换坦减益', () => {
  const actor = (id: string, name: string, kind: Actor['kind']): Actor => ({
    id, name, kind, samples: [],
  })
  const swing = (t: number, dst: string, kind: EventKind = 'damage'): LogEvent => ({
    ...log(t, kind, 0, '近战攻击'), dst, spellId: undefined,
  })
  const bite = (t: number, dst: string, extra?: string): LogEvent => ({
    ...log(t, 'debuff', 1263129, '恶毒之咬'), dst, extra, aura: 'debuff', amount: undefined,
  })
  const died = (t: number, dst: string): LogEvent => ({ ...log(t, 'death', 0, '死亡'), dst })
  const line = (events: LogEvent[], en = false) => {
    const f = {
      ...fight(3345),
      actors: [
        actor('boss', '加拉里斯', 'boss'), actor('a', '甲', 'player'), actor('b', '乙', 'player'),
      ],
      events,
    }
    const issue = finding('death', events.at(-1)!, events.filter((e) => e.dst === 'a').slice(-3, -1))
    return meleeNote(issue, f, roster(f, false), en)
  }
  // The tanks traded. A dodge counts as well as a hit, and the stacks are those at the last hit.
  const traded = [
    swing(5, 'b'), bite(20, 'a'), swing(30.2, 'a', 'miss'), swing(33, 'a'),
    bite(40, 'a', '2 层'), swing(41, 'a'), died(41.3, 'a'),
  ]
  assert.equal(line(traded), '加拉里斯 00:30 起攻击 甲，此前攻击 乙。阵亡时身上还有「恶毒之咬」2 层。')
  assert.equal(
    line(traded, true),
    '加拉里斯 had been on 甲 since 00:30, on 乙 before that. 甲 still carried Vicious Bite ×2.',
  )
  // The other tank fell first.
  const fell = [swing(5, 'b'), swing(50, 'b'), died(50.4, 'b'), swing(52, 'a'), died(52.1, 'a')]
  assert.equal(line(fell), '乙 00:50 阵亡后，加拉里斯 00:52 起攻击 甲。')
  assert.equal(line(fell, true), '加拉里斯 turned to 甲 at 00:52, after 乙 died at 00:50.')
  // Whoever died after the trade has nothing to do with it. A bite that is over is not named.
  assert.equal(
    line([
      swing(5, 'b'), bite(6, 'a'), { ...bite(26, 'a'), kind: 'remove' }, swing(30, 'a'),
      died(35, 'b'), swing(60, 'a'), died(60.2, 'a'),
    ]),
    '加拉里斯 00:30 起攻击 甲，此前攻击 乙。',
  )
  assert.equal(line([swing(3, 'a'), swing(5, 'a'), died(5.1, 'a')]), '加拉里斯 00:03 起攻击 甲。')
  // Any other last hit has its own card or nothing to say.
  assert.equal(line([swing(3, 'a'), { ...log(5, 'damage', 1263086), dst: 'a' }, died(5.1, 'a')]), '')
  assert.equal(line([swing(3, 'a'), died(9, 'a')]), '')
})

test('别名指向同一机制的技能卡；没有卡的遭遇保留本地建议且不显示出处', () => {
  const advance = card(3487, 'Inexorable Advance')
  assert.equal(cardFor(3487, 42), undefined)
  assert.equal(ruleCard({ fight: 3487 }, 42), undefined)
  assert.equal(ruleCard({ fight: 3487, card: 1297898 }, 42)?.card, advance)
  // An alias wins over the ID's own card, and never reaches into another encounter.
  assert.equal(ruleCard({ fight: 3487, card: 1297898 }, 1295641)?.card, advance)
  assert.equal(ruleCard({ fight: 3490, card: 1297898 }, 42), undefined)
  for (const row of adviceSources())
    if (row.alias) assert.ok(cardFor(row.fight, row.alias), row.label + ' alias is on a card')

  const blizzard = finding('position', log(10, 'damage', 1271394))
  assert.match(adviceFor(blizzard, fight(3410), false), /暴风雪/)
  assert.match(adviceFor(blizzard, fight(3410), true), /Blizzard/)
  assert.equal(adviceCard(blizzard, fight(3410)), undefined)
  const volley = finding('interrupt', log(10, 'cast', 8398))
  assert.match(adviceFor(volley, fight(3410), true), /Frostbolt Volley/)
  assert.equal(adviceCard(volley, fight(3410)), undefined)
})

test('未列入的读条有技能卡就引用，没有才用通用提醒', () => {
  // Haunt is not a listed kick, but Kathris has a card for it.
  const haunt = finding('interrupt', log(10, 'cast', 1269872))
  assert.equal(adviceFor(haunt, fight(3346), false), card(3346, 'Haunt').how[0])
  assert.equal(adviceCard(haunt, fight(3346))?.name[1], 'Haunt')
  const unknown = finding('interrupt', log(10, 'cast', 700))
  assert.match(adviceFor(unknown, fight(3346), false), /本场曾成功打断/)
  assert.equal(adviceCard(unknown, fight(3346)), undefined)
})

test('复制的提醒只在卡名与技能名不同时注明出处', () => {
  const f = fight(3487)
  const advance = card(3487, 'Inexorable Advance')
  const same = finding('position', log(10, 'damage', 1297898, '无情推进'))
  assert.equal(adviceText(same, f, false), advance.how[0])
  assert.equal(adviceText(same, f, true), advance.how[1])
  const pool = finding('position', log(10, 'damage', 1297905, '溢出法力'))
  assert.equal(adviceText(pool, f, false), advance.how[0] + '（技能卡：无情推进）')
  assert.equal(adviceText(pool, f, true), advance.how[1] + ' (Guide card: Inexorable Advance)')
  // The interface and the client can both be in another Chinese than the cards.
  try {
    preferences('zh-TW', false)
    for (const spell of ['无情推进', '無情進擊', 'Inexorable Advance'])
      assert.equal(adviceText(finding('position', log(10, 'damage', 1297898, spell)), f, false), advance.how[0])
  } finally {
    preferences(false, false)
  }
  // A death is titled with the hit that killed.
  const toss = card(3339, 'Boulder Toss')
  assert.equal(adviceText(killedBy(1291088, '投掷巨石'), fight(3339), false), toss.how[0])
  assert.equal(adviceText(killedBy(1291088, '投掷巨石'), fight(3339), true), toss.how[1])
  // Advice written here has no source to name.
  const blizzard = finding('position', log(10, 'damage', 1271394, '暴风雪'))
  assert.equal(adviceText(blizzard, fight(3410), false), adviceFor(blizzard, fight(3410), false))
})

test('没有规则也没有技能卡时不给空泛的建议', () => {
  const f = fight(999999)
  for (const kind of ['position', 'spread', 'raid', 'dispel', 'death'] as Cause[]) {
    const issue = finding(kind, log(10, kind === 'death' ? 'death' : 'damage', 424242))
    assert.equal(adviceFor(issue, f, false), '', kind)
    assert.equal(adviceFor(issue, f, true), '', kind)
    assert.equal(adviceText(issue, f, false), '', kind)
    assert.equal(adviceCard(issue, f), undefined, kind)
  }
})
