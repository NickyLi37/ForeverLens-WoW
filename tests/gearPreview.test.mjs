import { test } from 'node:test'
import assert from 'node:assert/strict'
import { equipmentPreview, talentPreview } from '../src/gearPreview.ts'
import { talentBuild } from '../src/loadout.ts'
import { lootData } from '../src/lootData.ts'
import { displayLoot } from '../src/loot.ts'
import { localizedLootName } from '../src/lootCache.ts'
import { classes } from '../src/analysis.ts'
import tips from '../src/gear/talentTips.json' with { type: 'json' }
import worn from '../src/gear/worn.json' with { type: 'json' }

const langs = ['zh-CN', 'en', 'zh-TW']
const text = (preview) => preview.lines.map((s) => s.text).join('\n')

test('Worn items keep the opening snapshot separate from base attributes, sets and quest sources', () => {
  const actor = { gear: [{ id: 279910, enchant: 2646, temp: 2625, ilvl: 62 }, { id: 280897 }, { id: 280894 }] }
  const trident = equipmentPreview(279910, 'zh-CN', actor, 0)
  assert.equal(trident.name, '屠兽者三叉戟')
  assert.equal(trident.level, 62)
  assert.match(text(trident), /140 – 210 伤害.*\n每秒伤害 53\.03\n\+26 敏捷/)
  assert.match(text(trident), /对野兽的攻击强度，\+1\.6% 命中/)
  assert.match(text(trident), /敏捷 \+25\n开战时的临时附魔 · 次级法力之油/)
  assert.match(text(trident), /塑造者之台.*95925/)
  assert.doesNotMatch(text(equipmentPreview(279910, 'zh-CN')), /次级法力之油|敏捷 \+25/)
  const shoulder = equipmentPreview(280897, 'zh-CN', actor, 1)
  assert.match(text(shoulder), /已穿戴 2 件/)
  assert.match(text(shoulder), /远程攻击强度.*24 攻击强度/)
  assert.equal(shoulder.lines.filter((s) => s.text.startsWith('4 件')).length, 1)
  assert.doesNotMatch(text(shoulder), /法力之油/)
  const atPull = equipmentPreview(279910, 'en', { gear: [{ id: 279910, ilvl: 70 }] }, 0)
  assert.equal(atPull.level, 70)
  assert.match(text(atPull), /Base attributes shown at item level 62/)
  assert.match(text(equipmentPreview(6134, 'zh-CN')), /无战斗属性/)
  assert.match(text(equipmentPreview(999999999, 'zh-CN')), /离线资料暂缺/)
  assert.ok(worn.items.length > 11000)
})

test('Journal names, the translated Strength formula and provisional names stay searchable without changing client titles', () => {
  for (const row of lootData.items) for (const lang of langs) {
    const result = displayLoot(row, lang)
    const verified = localizedLootName(row, lang)
    assert.ok(result.name && result.terms.includes(result.name), row[0] + ' ' + lang)
    if (verified) assert.equal(result.name, verified)
    else {
      if (row[0] === 249523) {
        assert.notEqual(lang, 'en')
        assert.equal(result.name, lang === 'zh-TW' ? '公式：附魔雙手武器 - 力量' : '公式：附魔双手武器 - 力量')
        assert.match(text(equipmentPreview(row[0], lang)), /力量提高 25 [点點]/)
      } else assert.match(result.name, /（[暂暫][译譯]）$/)
      assert.equal(result.original, row[2])
      assert.ok(result.terms.includes(row[2]))
      assert.ok(text(equipmentPreview(row[0], lang)).includes(row[2]), row[0])
    }
  }
})

test('Each of the 467 talents has a current and next rank for each language, including unspent talents', () => {
  const index = new Map(tips.map((t) => [t[0], t]))
  let seen = 0
  for (const tree of Object.keys(classes)) {
    const build = talentBuild({ spec: +tree, talents: [] })
    for (const { nodes } of build.tabs) for (const n of nodes) {
      const row = index.get(n.spell)
      assert.ok(row && row.length === n.max + 2, n.zh)
      seen++
      for (const [i, lang] of langs.entries()) for (let rank = 0; rank <= n.max; rank++) {
        const p = talentPreview({ ...n, rank }, lang)
        assert.equal(p.id, n.spell)
        assert.ok(p.name && p.spell && p.slot.includes(rank + '/' + n.max))
        if (rank > 0) assert.equal(p.lines[0].text, row[rank + 1][i])
        if (rank < n.max) assert.equal(p.lines.at(-2).text, row[rank + 2][i])
        assert.doesNotMatch(text(p), /(?:\$\w|\|[cHrT]|undefined|NaN|\{\{)/)
        if (i !== 1) assert.match(row[Math.max(rank, 1) + 1][i], /\p{Script=Han}/u, n.zh)
      }
    }
  }
  assert.equal(seen, 467)
})
