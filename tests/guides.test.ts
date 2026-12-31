import test from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { catalog, clientCatalog, identifyBoss } from '../src/catalog.ts'
import {
  guides,
  guideDate,
  guideFor,
  roles,
  links,
  guideTerms,
  matchingEvents,
  mechanicTags,
  audiences,
  concerns,
  mechanicUses,
  type Mechanic,
} from '../src/guidebook.ts'
import type { Fight } from '../src/model.ts'
import { abilityMatch } from '../src/abilityNames.ts'
import { adviceFor, cardFor, type Finding } from '../src/reviewRules.ts'
import { addonTrashLimit } from '../src/addonGuides.ts'
import { trashNote, trashPages } from '../src/trash.ts'
import { catalog as bosses, zoneArtKey } from '../src/catalog.ts'
import translated from '../src/locales/trash.json' with { type: 'json' }

const { referenceURL } = createRequire(import.meta.url)('../desktop/guide-links.cjs')

test('图鉴覆盖所有独立遭遇和三种职责，双语条目及来源不缺项', () => {
  assert.deepEqual(Object.keys(guides).sort(), clientCatalog.map((c) => String(c.encounter)).sort())
  assert.deepEqual(roles, ['tank', 'dps', 'heal'])
  const referenced = new Set<string>()
  for (const { encounter, raid } of clientCatalog) {
    const a = guides[encounter]
    if (encounter !== 3312) assert.equal(guideFor(encounter), a)
    assert.ok(a, String(encounter))
    assert.ok(!('general' in a || 'lead' in a))
    for (const r of roles) {
      const [cn, en]: [string, string] = a[r]
      assert.equal(a[r].length, 2)
      assert.match(cn, /\p{Script=Han}/u)
      assert.doesNotMatch(en, /\p{Script=Han}/u)
      assert.equal(cn.trim(), cn)
      assert.equal(en.trim(), en)
      assert.ok(cn.length <= 60 && en.length > 6 && en.length <= 190, encounter + ' ' + r)
      // What is still open belongs in the status, not in the advice to a player.
      assert.doesNotMatch(cn, /待核实|未核实/)
    }
    assert.ok(a.sources.length >= 2)
    if (raid) assert.ok(a.sources.includes('hotfix') && a.sources.length >= 3)
    assert.equal(a.sources.length, new Set(a.sources).size)
    a.sources.forEach((k) => referenced.add(k))
    const labels = new Set()
    for (const [cn, en] of a.focus || []) {
      assert.ok(cn && en)
      assert.equal(labels.has(cn), false)
      labels.add(cn)
      if (encounter !== 3312) assert.ok(guideTerms(encounter).includes(en))
    }
  }
  for (const { rows } of Object.values(trashPages)) for (const { sources } of rows) sources.forEach((k) => referenced.add(k))
  assert.deepEqual([...referenced].sort(), Object.keys(links).sort())
  assert.equal(guideFor(-1), undefined)
  assert.equal(guides[3312].status, 'unverified')
  assert.equal(guideFor(3312), undefined)
  assert.equal(guideTerms(3312), '')
  assert.equal(guideFor(3760)?.status, 'legacy')
})

test('桌面端只接受静态资料键，不接收外部网址、参数或原型键', () => {
  for (const [k, url] of Object.entries(links)) {
    assert.equal(referenceURL('guide:' + k), new URL(url).href, k)
    assert.equal(new URL(url).protocol, 'https:')
    assert.doesNotMatch(url, /localhost|file:|[?#@]/i)
  }
  for (const bad of [
    'https://www.method.gg',
    'guide:',
    'guide:constructor',
    'guide:__proto__',
    'guide:hotfix#x',
    'guide:hotfix/a',
    'guide:hotfix?player=x',
    'guide:../../etc',
    'guide:javascript:alert',
    'guide:hotfix\n',
    42,
    null,
    {},
  ])
    assert.equal(referenceURL(bad), undefined)
})

test('同名技能按遭遇区分，客户端和首领实体别名指向同一场战斗', () => {
  assert.ok(guideTerms(343).includes('Sacrifice'))
  assert.ok(guideTerms(2734).includes('Immolate'))
  for (const name of ['The Butcher', '屠夫', 'The Baron', '男爵']) {
    const entry = identifyBoss({ encounter: 0, mapId: 2999, name, result: 'kill' })
    assert.equal(entry?.encounter, 3355)
    assert.equal(entry?.npc, 250660)
  }
})

test('同一遭遇内只列敌对技能和被打断、被驱散的法术，保留同名不同编号和第一次时间', () => {
  const f = {
    encounter: 3341,
    name: 'Test',
    result: 'kill',
    actors: [
      { id: 1, kind: 'player' },
      { id: 2, kind: 'boss' },
      { id: 3, kind: 'enemy' },
    ],
    events: [
      { kind: 'cast', src: 1, dst: 2, spell: '星辰坠落', spellId: 1, t: 1 },
      { kind: 'cast', src: 2, dst: 1, spell: '星辰坠落', spellId: 1295752, t: 2 },
      { kind: 'hit', src: 2, dst: 1, spell: 'Starfall', spellId: 1295752, t: 3 },
      { kind: 'hit', src: 3, dst: 1, spell: 'starfall', spellId: 12, t: 4 },
      {
        kind: 'interrupt',
        src: 1,
        dst: 3,
        spell: 'Kick',
        spellId: 6,
        extra: '奇点',
        extraId: 17,
        t: 6,
      },
      {
        kind: 'dispel',
        src: 1,
        dst: 3,
        spell: 'Purge',
        spellId: 4,
        extra: 'Lunar Mark',
        extraId: 24,
        t: 7,
      },
      {
        kind: 'dispel',
        src: 1,
        dst: 1,
        spell: 'Cure',
        spellId: 8,
        extra: 'Lunar Mark',
        extraId: 25,
        t: 8,
      },
    ],
  } as unknown as Fight
  assert.deepEqual(
    matchingEvents(3341, f).map(({ id, count, t }) => [id, count, t]),
    [
      [1295752, 2, 2],
      [17, 1, 6],
      [24, 1, 7],
      [12, 1, 4],
    ],
  )
  assert.deepEqual(matchingEvents(3348, f), [])
  assert.deepEqual(matchingEvents(3341, { ...f, result: 'pack' }), [])
  assert.deepEqual(matchingEvents(3341), [])
})

test('扩充攻略的提醒、技能卡、阶段和开打前准备结构完整，长度适合界面', () => {
  const han = /\p{Script=Han}/u
  const pair = (value: unknown, zh: number, en: number, where: string) => {
    assert.ok(Array.isArray(value) && value.length === 2, where)
    const [cn, eng] = value as [string, string]
    assert.equal(typeof cn, 'string', where)
    assert.equal(typeof eng, 'string', where)
    assert.equal(cn.trim(), cn, where)
    assert.equal(eng.trim(), eng, where)
    assert.match(cn, han, where)
    assert.doesNotMatch(eng, han, where)
    assert.ok(cn.length <= zh, where + ' 中文 ' + cn.length + ' > ' + zh)
    assert.ok(eng.length > 2 && eng.length <= en, where + ' English ' + eng.length + ' > ' + en)
  }
  let detailed = 0
  for (const [id, a] of Object.entries(guides)) {
    if (a.evidence !== undefined) assert.ok(['log', 'sources'].includes(a.evidence), id)
    if (a.prep) pair(a.prep, 70, 200, id + ' prep')
    if (a.alerts) {
      assert.ok(a.alerts.length >= 2 && a.alerts.length <= 4, id + ' alerts')
      a.alerts.forEach((x, i) => pair(x, 48, 150, id + ' alert ' + i))
      assert.equal(new Set(a.alerts.map((x) => x[0])).size, a.alerts.length, id)
    }
    if (a.phases) {
      assert.ok(a.phases.length >= 2 && a.phases.length <= 4, id + ' phases')
      a.phases.forEach((x, i) => {
        pair(x.name, 16, 44, id + ' phase name ' + i)
        pair(x.text, 70, 200, id + ' phase ' + i)
      })
    }
    if (!a.mechanics) continue
    detailed++
    assert.ok(a.mechanics.length >= 3 && a.mechanics.length <= 8, id + ' mechanics')
    const owned = new Set<number>(),
      names = new Set<string>()
    a.mechanics.forEach((m, i) => {
      const where = id + ' mechanic ' + i
      pair(m.name, 16, 44, where + ' name')
      pair(m.what, 70, 200, where + ' what')
      pair(m.how, 70, 200, where + ' how')
      assert.equal(names.has(m.name[0]), false, where + ' 重名')
      names.add(m.name[0])
      if (m.who) assert.ok(audiences.includes(m.who), where)
      for (const tag of m.tags || []) assert.ok(mechanicTags.includes(tag), where + ' ' + tag)
      assert.equal(new Set(m.tags).size, (m.tags || []).length, where)
      assert.ok((m.tags || []).length <= 3, where + ' 标签过多')
      for (const spell of m.ids || []) {
        assert.ok(Number.isInteger(spell) && spell > 0, where)
        // One spell belongs to one card, otherwise the pull lookup is ambiguous.
        assert.equal(owned.has(spell), false, where + ' 重复技能编号 ' + spell)
        owned.add(spell)
      }
    })
  }
  assert.ok(detailed >= 23)
  // Every raid boss carries the full guide: warnings, a setup line and at least three cards.
  for (const { encounter, raid } of catalog) {
    if (!raid) continue
    const a = guideFor(encounter)!
    assert.ok(a.alerts && a.alerts.length >= 2, encounter + ' alerts')
    assert.ok(a.mechanics && a.mechanics.length >= 3, encounter + ' mechanics')
    assert.ok(a.prep, encounter + ' prep')
    assert.ok(a.evidence, encounter + ' evidence')
  }
})

test('常见的致命技能都有应对：奥术池、相位撕裂、普通射击和脚下喷发各归一张卡', () => {
  for (const [encounter, spell, name] of [
    [3339, 1291383, '奥术绽放'],
    [3339, 1294938, '相位撕裂'],
    [3340, 1272941, '射击'],
    [3346, 1289433, '夺魂'],
  ] as const) {
    const found = cardFor(encounter, spell)
    assert.equal(found?.card.name[0], name, String(spell))
  }
  // The one that dies to the pool or the vent is told to leave it.
  assert.match(cardFor(3339, 1291383)!.card.how[0], /离开脚下的奥术池/)
  assert.match(cardFor(3346, 1289433)!.card.how[0], /走出脚下喷发/)
})

test('三个团本都有危险小怪，每只写清做什么、怎么办和依据', () => {
  const raids = new Set(bosses.filter((b) => b.raid).map((b) => zoneArtKey(b.zone)!))
  assert.deepEqual(Object.keys(trashPages).sort(), [...raids].sort())
  const told = new Set<number>()
  for (const [key, { checked, evidence, rows }] of Object.entries(trashPages)) {
    assert.ok(checked > guideDate && evidence, key)
    // Onyxia's Lair has one kind of guard and nothing else on the way.
    assert.ok(rows.length >= (key === '249' ? 1 : 3) && rows.length <= addonTrashLimit, key)
    const spells = new Set<number>()
    for (const { npc, name, ids, what, how, sources } of rows) {
      assert.equal(told.has(npc), false, String(npc))
      told.add(npc)
      for (const [cn, en] of [name, what, how]) {
        assert.match(cn, /\p{Script=Han}/u)
        assert.doesNotMatch(en, /\p{Script=Han}/u)
        assert.ok(cn === cn.trim() && en === en.trim() && cn.length <= 60 && en.length <= 170, npc + ' ' + cn)
      }
      assert.ok(ids.length && sources.length && sources.every((k) => Object.hasOwn(links, k)), String(npc))
      for (const id of ids) {
        assert.equal(spells.has(id), false, String(id))
        spells.add(id)
        assert.equal(trashNote(+key, id)?.npc, npc)
      }
    }
  }
  assert.deepEqual(Object.keys(translated).map(Number).sort(), [...told].sort())
  // A creature elsewhere can use the same Cleave.
  assert.equal(trashNote(409, 20203), undefined)
  assert.equal(trashNote(undefined, 20203), undefined)
})

test('小怪的说法与实战日志相符：灭过团的泽弗莱拉在列，法力黑洞不叫人去断', () => {
  const note = (npc: number) => trashPages[3052].rows.concat(trashPages[2981].rows).find((row) => row.npc === npc)!
  // No spell without a prevention type in the client was ever interrupted: 40 kinds, 1,638 casts.
  const dragon = note(277690)
  assert.match(dragon.what[0], /法力黑洞.*断不了/)
  assert.match(dragon.what[1], /Mana Void.*cannot interrupt/)
  assert.doesNotMatch(dragon.how.join(' '), /断|nterrupt|kick/)
  // Pulled without Sentinels it fell in about 40 seconds, both times. With them ten members died.
  assert.match(dragon.how[0], /清掉旁边的哨兵/)
  // Measured on 19 plain hits on others than tanks: a quarter of their health, 55% at most.
  const mauler = note(263407)
  assert.match(mauler.what[0], /一下约掉 25% 血/)
  assert.match(mauler.what[1], /takes about 25% of the health/)
})

test('死于危险小怪也有应对，它混进首领战时同样，普通攻击看是谁打的', () => {
  const at = (mapId: number, encounter: number, spellId: number, npc = 1) => {
    const src = ['Creature', 0, 1, mapId, 1, npc, '0000000001'].join('-')
    const hit = { kind: 'damage', src, dst: 'p', taken: 'p', spell: 'x', spellId, amount: 2000, t: 9.8 }
    const event = { kind: 'death', src: '', dst: 'p', spell: '', t: 10 }
    const f = { mapId, encounter, duration: 20, actors: [], events: [hit, event] } as unknown as Fight
    return adviceFor({ kind: 'death', event, evidence: [hit], hits: [], deaths: [] } as unknown as Finding, f, false)
  }
  assert.match(at(3052, 0, 1299778), /换坦/)
  assert.match(at(249, 1084, 20203), /四只都清掉再开首领/)
  assert.equal(at(2981, 3341, 20203), '')
  // The card of the boss comes first.
  assert.equal(at(249, 1084, 1298428), cardFor(1084, 1298428)!.card.how[0])
  // A plain hit has no spell of its own. The creature that dealt it tells, under each of its numbers.
  for (const [key, { rows }] of Object.entries(trashPages))
    for (const { npc, also = [], how } of rows)
      for (const id of [npc, ...also]) assert.equal(at(+key, 0, 6603, id), how[0], String(id))
  // The answer stands alone then, without the ability above it, so it names what to dispel.
  assert.match(at(2981, 0, 6603, 263450), /^雾腐病/)
  assert.equal(at(3052, 0, 6603, 274258), at(3052, 0, 6603, 266598))
  assert.match(at(249, 1084, 6603, 12129), /四只都清掉再开首领/)
  // Not the hits of a creature that is on no list or on that of another raid, and no other ability.
  assert.equal(at(3052, 0, 6603, 267967), '')
  assert.equal(at(2981, 0, 6603, 267968), '')
  assert.equal(at(3052, 0, 1299877, 267535), '')
})

test('进牢狱和召出隐藏首领要做什么，写在四个首领的攻略里，可选的排最后', () => {
  const told = Object.entries(guides).filter(([, a]) => a.start)
  assert.deepEqual(told.map(([id]) => +id).sort(), [3485, 3487, 3488, 3490])
  for (const [id, a] of told) {
    assert.ok(a.start!.length >= 2 && a.start!.length <= 3)
    for (const [cn, en] of a.start!) {
      assert.ok(cn.length <= 80 && Buffer.byteLength(en) <= 230, id + ' ' + cn.length + ' ' + en.length)
      assert.match(cn, /\p{Script=Han}/u)
      assert.doesNotMatch(en, /\p{Script=Han}/u)
    }
  }
  assert.match(guides[3487].start![0][0], /守望者胸针/)
  assert.match(guides[3488].start![0][0], /复活术.*对话/)
  const optional = guides[3488].start!.findIndex(([cn]) => cn.startsWith('可选'))
  assert.equal(optional, guides[3488].start!.length - 1)
  assert.ok(guideTerms(3490).includes('守望者胸针'))
})

test('单独核对过的攻略写自己的日期，晚于共用日期', () => {
  for (const [id, a] of Object.entries(guides)) {
    if (a.checked === undefined) continue
    assert.equal(new Date(a.checked).toISOString().slice(0, 10), a.checked, id)
    assert.ok(a.checked > guideDate, id)
  }
})

test('官方热修和实战日志改正过的内容不会退回旧说法', () => {
  const card = (id: number, name: string) => {
    const found = guides[id].mechanics!.find((m) => m.name[1] === name)
    assert.ok(found, id + ' ' + name)
    return found
  }
  const both = (value: [string, string], zh: RegExp, en: RegExp) => {
    assert.match(value[0], zh)
    assert.match(value[1], en)
  }
  // Since 17 December the first heal on Ala'ro is the pull.
  both(guides[3342].alerts![0], /第一次治疗就会开战/, /first heal .* starts the fight/)
  const beam = card(3342, 'Lucent Beam')
  assert.ok(beam.ids!.includes(1300821) && beam.tags!.includes('dispel'))
  // One hotfix, dated 16 December in the west and 17 December in China, changed these after the
  // pulls were recorded. The logs still show the old values: 6 mushrooms a second, 2 s, 8 and 5
  // players, 1.5 s and 25 s.
  assert.doesNotMatch(card(3344, 'Putrefaction').what.join(' '), /每秒 6 个|6 mushrooms a second/)
  both(card(3338, 'Writhing Agony').what, /每 3 秒/, /every 3 seconds/)
  both(card(3340, 'Ruination').what, /5 名玩家/, /5 players/)
  both(card(3341, 'Lunar Mark').what, /点 3 人/, /3 players/)
  both(card(3345, 'Reeking Miasma').what, /每 2 秒/, /every 2 seconds/)
  both(card(3346, 'Shrouding Bolt').what, /持续 15 秒/, /for 15 seconds/)
  for (const id of [3338, 3340, 3341, 3344, 3345, 3346]) assert.equal(guides[id].evidence, 'log')
  // Two guides want the pearls placed together. In a recorded pull the third one came 77 seconds
  // after the second and Gharalis still appeared, so it is advice.
  both(guides[3345].prep!, /最好一起放.*3 颗还是 4 颗/, /ideally all together.*three or four/)
  // Measured in recorded pulls: the client table lists 0.25 s, a 2 s cast and 24 s.
  both(card(3340, 'Lightning Aura').what, /每 2\.5 秒/, /every 2\.5 seconds/)
  both(card(3485, 'Ravish').what, /^瞬发/, /^Instant/)
  both(card(3487, 'Arcane Cascade').what, /约 21 秒/, /about 21 sec/)
})

test('阶段触发条件写法合法，施法编号有出处，血量阈值逐段下降，未核对的只用攻略写明的数值', () => {
  // Seen opening the phase in recorded pulls, but not an ability with a card of its own.
  const uncarded: Record<number, number[]> = {
    3349: [1269150], // Wild Form starts its 15-second transition
    3340: [1272794], // Elune's Blessing moving onto Sylvestris
    3341: [1271632], // Astral Bulwark, the cast that leads into Lunar Cascade
  }
  const keys = ['hp', 'unit', 'cast', 'time', 'every', 'for', 'final', 'approx']
  const several = (v: number | number[]) => (Array.isArray(v) ? v : [v])
  let drawn = 0
  for (const [id, a] of Object.entries(guides)) {
    if (!a.phases) {
      assert.equal(uncarded[+id], undefined, id)
      continue
    }
    const carded = new Set(a.mechanics?.flatMap((m) => m.ids || []))
    const used = new Set<number>()
    const floor = new Map<number, number>()
    const numbers = (text: string) => (text.match(/\d+/g) || []).map(Number)
    const written = a.phases.flatMap((p) => numbers(p.name[0] + p.text[0]))
    a.phases.forEach((p, i) => {
      const w = p.when
      const where = id + ' phase ' + i + ' when'
      if (w === undefined) return
      assert.ok(w && typeof w === 'object' && !Array.isArray(w), where)
      for (const k of Object.keys(w)) assert.ok(keys.includes(k), where + ' 未知字段 ' + k)
      const kinds = +(w.hp !== undefined) + +(w.cast !== undefined) + +(w.time !== undefined)
      assert.ok(kinds === 1 || (kinds === 0 && w.unit !== undefined), where + ' 只能有一种触发')
      if (w.unit !== undefined) {
        assert.ok(Number.isInteger(w.unit) && w.unit > 0, where)
        assert.ok(w.cast === undefined && w.time === undefined, where + ' unit 只配 hp')
      }
      if (w.hp !== undefined) {
        assert.ok(typeof w.hp === 'number' && w.hp >= 0 && w.hp < 100, where)
        assert.ok(i > 0, where + ' 首个阶段从开战算起')
        const whose = w.unit || 0
        assert.ok(w.hp < (floor.get(whose) ?? 100), where + ' 阈值应逐段下降')
        floor.set(whose, w.hp)
      }
      if (w.cast !== undefined) {
        assert.ok(several(w.cast).length > 0, where)
        for (const spell of several(w.cast)) {
          assert.ok(Number.isInteger(spell) && spell > 0, where)
          assert.ok(
            carded.has(spell) || uncarded[+id]?.includes(spell),
            where + ' 编号不在技能卡上 ' + spell,
          )
          // One spell opens one phase, otherwise the phases would flip back and forth.
          assert.equal(used.has(spell), false, where + ' 重复触发编号 ' + spell)
          used.add(spell)
        }
      }
      if (w.time !== undefined) {
        const times = several(w.time)
        assert.ok(times.length > 0, where)
        times.forEach((t, j) =>
          assert.ok(Number.isFinite(t) && t > (times[j - 1] ?? 0), where + ' 时间应递增'),
        )
      }
      if (w.every !== undefined) {
        assert.ok(typeof w.time === 'number', where + ' every 只配单个 time')
        assert.ok(Number.isFinite(w.every) && w.every >= 10, where + ' every')
      }
      if (w.for !== undefined) {
        assert.ok(w.for >= 3 && w.for <= 120, where + ' for')
        assert.equal(w.final, undefined, where + ' 限时阶段不会是最终阶段')
      }
      if (w.final !== undefined) {
        assert.equal(w.final, true, where)
        assert.equal(i, a.phases!.length - 1, where + ' final 只用于最后一个阶段')
      }
      if (w.approx !== undefined) assert.equal(w.approx, true, where)
      // Without a recorded pull, only the thresholds and timings the text itself states.
      if (a.evidence !== 'log') {
        assert.equal(w.approx, true, where + ' 未经日志核对需标 approx')
        assert.ok(w.cast === undefined && w.unit === undefined && w.for === undefined, where)
        if (w.hp !== undefined)
          assert.ok(
            numbers(p.name[0] + p.text[0]).includes(w.hp),
            where + ' 阈值须出自本阶段文字 ' + w.hp,
          )
        if (w.time !== undefined) {
          // A rotation is some stated interval, or a whole number of them.
          const steps = [...several(w.time), w.every ?? 0]
          assert.ok(
            written.some((n) => n >= 10 && steps.every((t) => t % n === 0)),
            where + ' 时间须出自阶段文字',
          )
        }
      }
    })
    for (const spell of uncarded[+id] || [])
      assert.ok(used.has(spell), id + ' 多余的例外编号 ' + spell)
    if (a.phases.some((p) => p.when)) drawn++
  }
  assert.ok(drawn >= 15)
})

test('技能卡按编号在一场战斗里定位，计数与事件查找一致，并按职责筛选', () => {
  const id = 3491,
    cards = guideFor(id)!.mechanics!
  const first = cards.findIndex((m) => m.ids?.length),
    second = cards.findIndex((m, i) => i > first && m.ids?.length)
  assert.ok(first >= 0 && second > first)
  const a = cards[first].ids![0],
    b = cards[second].ids![0]
  const f = {
    encounter: id,
    name: 'Test',
    result: 'wipe',
    actors: [
      { id: 'p', kind: 'player' },
      { id: 'b', kind: 'boss' },
    ],
    events: [
      { kind: 'cast', src: 'p', dst: 'b', spell: 'x', spellId: a, t: 1 },
      { kind: 'cast', src: 'b', dst: 'p', spell: 'x', spellId: a, t: 5 },
      { kind: 'hit', src: 'b', dst: 'p', spell: 'x', spellId: a, t: 9 },
      { kind: 'interrupt', src: 'p', dst: 'b', spell: 'Kick', spellId: 6, extraId: b, t: 12 },
      { kind: 'hit', src: 'b', dst: 'p', spell: 'y', spellId: 999999999, t: 13 },
    ],
  } as unknown as Fight
  const uses = mechanicUses(id, f)
  assert.equal(uses.length, cards.length)
  // Boss debuffs are often logged with the afflicted player as source, so every row counts.
  assert.deepEqual(uses[first], { count: 3, t: 1, spells: [a] })
  assert.deepEqual(uses[second], { count: 1, t: 12, spells: [b] })
  assert.equal(uses.filter(Boolean).length, 2)
  for (const [index, use] of uses.entries()) {
    if (!use) continue
    const query = use.spells.map((spell) => '#' + spell).join(' ')
    assert.equal(f.events.filter((e) => abilityMatch(e, query)).length, use.count, String(index))
  }
  const hit = f.events[2]
  assert.ok(abilityMatch(hit, '#1 #' + a) && abilityMatch(hit, a + ', 7'))
  assert.equal(abilityMatch(hit, '#1 #7'), false)
  assert.deepEqual(mechanicUses(id, { ...f, result: 'pack' }), [])
  assert.deepEqual(mechanicUses(3483, f), [])
  assert.deepEqual(mechanicUses(id), [])
  assert.deepEqual(mechanicUses(-1, f), [])

  const card = (who?: Mechanic['who']) => ({ who }) as Mechanic
  for (const who of [undefined, ...audiences]) {
    assert.ok(roles.some((role) => concerns(card(who), role)))
  }
  assert.ok(concerns(card('all'), 'heal') && concerns(card(), 'tank'))
  assert.ok(concerns(card('tank'), 'tank') && !concerns(card('tank'), 'heal'))
  assert.ok(concerns(card('melee'), 'dps') && concerns(card('ranged'), 'dps'))
  assert.ok(!concerns(card('melee'), 'tank') && !concerns(card('heal'), 'dps'))
  for (const term of [cards[0].name[0], cards[0].how[1], guideFor(id)!.alerts![0][0]])
    assert.ok(guideTerms(id).includes(term))
})
