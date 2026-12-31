import assert from 'node:assert/strict'
import { test } from 'node:test'
import { classes } from '../src/analysis.ts'
import { best, bestClasses, bestFor, bestItems, bestSearch, routeFor, routeText, specLabel, wantedBy } from '../src/best.ts'
import { equipmentPreview } from '../src/gearPreview.ts'
import { guides } from '../src/guidebook.ts'
import { gearFacts } from '../src/lootDetails.ts'
import { lootData, lootRow } from '../src/lootData.ts'
import { bossLoot } from '../src/loot.ts'
import { item } from '../src/loadout.ts'
import { referenceURL } from '../desktop/guide-links.cjs'

const slotTypes = [[1], [2], [3], [16], [5, 20], [9], [10], [6], [7], [8],
  [11], [11], [12], [12], [13, 17, 21], [13, 14, 22, 23], [15, 25, 26, 28]]
const languages = ['zh-CN', 'en', 'zh-TW']
const all = new Set()

test('BiS covers all talent trees, valid inventory slots, usable classes and both factions', () => {
  assert.deepEqual(bestClasses, Object.keys(classes).map(Number))
  assert.equal(best.sets.length, 28)
  assert.equal(new Set(best.sets.map((s) => s.id)).size, best.sets.length)
  assert.equal(best.sets.filter((s) => s.prep).length, 2)
  for (const tree of bestClasses) {
    const profiles = best.sets.filter((s) => s.tree === tree)
    assert.deepEqual([...new Set(profiles.map((s) => s.tab))], [0, 1, 2])
    for (const lang of languages)
      assert.equal(new Set(profiles.map((s) => specLabel(s, lang))).size, profiles.length)
  }
  for (const s of best.sets) {
    assert.match(s.guide, /^https:\/\/www\.wowhead\.com\/forever\/guide\/classes\//)
    assert.equal(referenceURL('bis:' + s.id), s.guide)
    assert.equal(referenceURL('raid:' + s.id), s.supplement)
    assert.ok(!s.supplementRevision || (s.supplement && s.supplementRevision >= s.revision && s.supplementRevision <= best.checked), s.id)
    for (const horde of [false, true]) for (const pre of s.prep ? [false, true] : [false]) {
      const list = bestItems(s, horde, pre)
      assert.equal(list.length, slotTypes.length)
      assert.equal(list.length, new Set(list).size)
      assert.equal(list[15] === 0, item(list[14]).type === 17)
      list.forEach((id, i) => {
        if (i === 15 && !id) return
        all.add(id)
        const label = s.id + ' #' + id
        const data = item(id)
        assert.ok(data?.zh && data.en && data.icon && slotTypes[i].includes(data.type), label)
        const fact = gearFacts(id)
        assert.ok(fact, label)
        if (fact.classes)
          assert.ok(fact.classes.some((c) => classes[s.tree][0].startsWith(c)), label)
        if (horde) assert.ok(!best.horde[id], label)
        else assert.ok(!Object.values(best.horde).includes(id), label)
      })
    }
  }
  assert.equal(all.size, 252)
  assert.equal(bestFor({ spec: 1485, talents: [{ node: 104960, rank: 3 }] }).id, 'hunter/beast-mastery')
  for (const key of ['bis:no/such', 'bis:../file', 'raid:mage/fire?x', 'bis:https://example.com', null])
    assert.equal(referenceURL(key), undefined)
})

test('Every BiS source resolves. Only an actual boss roll can carry its estimate', () => {
  const kinds = new Set()
  const ids = new Set(best.sets.flatMap((s) => [s.items, s.prep ?? [], bestItems(s, true), bestItems(s, true, true)].flat()).filter(Boolean))
  assert.equal(ids.size, 252)
  for (const id of ids) for (const lang of languages) {
    const path = routeFor(id, lang)
    kinds.add(path.kind)
    assert.ok(path.title && routeText(path, lang).includes(path.title), String(id))
    const preview = equipmentPreview(id, lang)
    assert.ok(preview.level > 0 && preview.lines.length > 1)
    assert.equal(preview.lines.at(-1).text, routeText(path, lang))
    if (lang !== 'en') assert.match(preview.name, /\p{Script=Han}/u)
    if (path.encounter) {
      assert.ok(lootData.bosses[path.encounter].includes(path.drop))
      const source = bossLoot(path.encounter, lang).find((i) => i.id === path.drop)
      assert.equal(source.rate, path.rate)
      if (path.kind === 'token') {
        assert.equal(source.source, 'token')
        assert.equal(path.drop, best.tokens[id])
        assert.notEqual(path.drop, id)
        assert.ok(path.detail.includes(source.name))
      }
    } else {
      assert.equal(path.rate, undefined)
      if (path.drop) assert.ok(lootRow(path.drop))
    }
  }
  assert.deepEqual([...kinds].sort(), ['chest', 'craft', 'drop', 'quest', 'rare', 'rep', 'token', 'vendor', 'world'])
  const shoulder = routeFor(280897, 'zh-CN')
  assert.equal(shoulder.drop, 279028)
  assert.match(shoulder.detail, /斯坦索姆/)
  assert.match(bestSearch(280897, shoulder, 'zh-CN'), /#279028/)
  assert.equal(routeFor(266153, 'en').drop, 266151)
  assert.equal(routeFor(266153, 'en').rate, undefined)
  // The sword is the reward of a quest. The chance is that of the glaive which starts it.
  const sword = routeFor(276786, 'zh-CN')
  assert.equal(sword.kind, 'quest')
  assert.equal(sword.drop, 269027)
  assert.match(sword.detail, /翁布里诺斯/)
  assert.match(routeText(sword, 'zh-CN'), /任务物品估算 \d+%/)
  // Its quest goes by way of Dire Maul before it comes to the raid, and only a worn glaive counts.
  assert.match(sword.detail, /装备着.+海加尔山.+厄运之槌.+海加尔山接团本任务.+翁布里诺斯/)
  assert.match(routeFor(276786, 'en').detail, /equipped.+Hyjal.+Dire Maul.+Hyjal for the raid quest.+Umbrinoth/)
  assert.ok(wantedBy(best.sets.find((s) => s.id === 'warrior/fury')).has(269027))
  assert.match(routeFor(278957, 'zh-CN').detail, /参与战斗/)
  assert.match(routeFor(279910, 'zh-CN').title, /95925/)
  // The Watchers have one quartermaster. The guides send players there for the way into the prison.
  for (const [lang, zone] of [['zh-CN', '冬泉谷'], ['en', 'Winterspring']]) {
    assert.ok(guides[3485].start.flat().some((line) => line.includes(zone)))
    for (const id of [275981, 275982, 275983, 275984]) assert.ok(routeFor(id, lang).title.includes(zone), String(id))
  }
})
