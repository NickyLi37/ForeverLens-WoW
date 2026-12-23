import assert from 'node:assert/strict'
import { test } from 'node:test'
import { best, bestClasses } from '../src/best.ts'
import { talentLayout } from '../src/loadout.ts'
import { talentPlan, planNote } from '../src/plans.ts'
import { talentPreview } from '../src/gearPreview.ts'
import links from '../desktop/guide-links.cjs'

test('Both level 60 builds for every spec can be followed one point at a time', () => {
  assert.equal(bestClasses.length, 9)
  assert.equal(best.sets.length, 28)
  const all = new Set()
  const arrows = new Set()
  for (const profile of best.sets) {
    const ranks = []
    for (const mode of ['pve', 'pvp']) {
      const plan = talentPlan(profile, mode)
      const tag = profile.id + ' ' + mode
      assert.equal(plan.guide, links.referenceURL('talents:' + profile.id), tag)
      assert.match(plan.guide, /^https:\/\/www\.wowhead\.com\/forever\/guide\/classes\//)
      assert.equal(plan.tabs.length, 3)
      assert.equal(plan.total, 51)
      assert.equal(plan.split, plan.tabs.map((tab) => tab.points).join('/'))
      const points = [0, 0, 0]
      const learned = new Map()
      const cells = new Set()
      for (const [tree, tab] of plan.tabs.entries()) {
        for (const n of tab.nodes) {
          const cell = [tree, n.row, n.col].join('/')
          assert.ok(!cells.has(cell), tag + ' duplicate ' + cell)
          cells.add(cell)
          all.add(n.node)
          assert.equal(plan.path.has(n.node), !!n.rank, tag)
          assert.ok(n.rank >= 0 && n.rank <= n.max, tag)
        }
      }
      ranks.push(plan.tabs.flatMap((tab) => tab.nodes.map((n) => n.rank)))
      for (const [a, b] of plan.arrows) arrows.add(a + '>' + b)
      let spent = 0
      for (const { talent: n, tree, first, last } of plan.steps) {
        assert.equal(first, spent + 1, tag)
        assert.equal(last, spent + n.rank, tag)
        assert.ok(!learned.has(n.node), tag)
        assert.ok(plan.tabs[tree].nodes.includes(n))
        for (const p of plan.parents.get(n.node) ?? []) assert.equal(learned.get(p.node), p.max, tag)
        for (let k = first; k <= last; k++) {
          assert.ok(points[tree] >= n.row * 5, tag)
          points[tree]++
          learned.set(n.node, k - first + 1)
          spent++
        }
      }
      assert.equal(spent, 51, tag)
      assert.equal(points.join('/'), plan.split, tag)
      assert.equal(talentLayout(profile.tree, []).total, 0, 'Presets never change a logged build')
    }
    assert.notDeepEqual(ranks[0], ranks[1], profile.id)
  }
  assert.equal(all.size, 467)
  assert.equal(arrows.size, 72)
  assert.equal(links.referenceURL('talents:hunter/marksmanship?x'), undefined)
})

test('Every node including skipped talents has a name, allocation and full rank effects in all three languages', () => {
  for (const tree of bestClasses) {
    const profile = best.sets.find((s) => s.tree === tree)
    const plan = talentPlan(profile, 'pve')
    for (const locale of ['zh-CN', 'zh-TW', 'en']) {
      for (const n of plan.tabs.flatMap((tab) => tab.nodes)) {
        const tip = talentPreview(n, locale, plan)
        const tag = locale + ' ' + n.spell
        assert.ok(n.icon && tip.name.trim(), tag)
        assert.equal(tip.lines.filter((line) => line.tone === 'normal').length, n.max, tag)
        assert.match(tip.slot, new RegExp(n.rank + '/' + n.max))
        assert.equal(tip.lines[0].tone, n.rank ? 'gold' : 'muted')
        for (const line of tip.lines) {
          assert.ok(line.text.trim(), tag)
          assert.doesNotMatch(line.text, /\$\w|undefined|\|[cr]|<br/i, tag)
        }
      }
    }
  }
})

test('Guide-specific hybrid builds and rank corrections are visible', () => {
  const profile = (id) => best.sets.find((p) => p.id === id)
  const hunter = profile('hunter/marksmanship')
  assert.equal(talentPlan(hunter, 'pve').split, '7/39/5')
  assert.equal(talentPlan(hunter, 'pvp').split, '0/40/11')
  const def = talentPlan(profile('warrior/protection'), 'pvp')
  assert.equal(def.split, '0/19/32')
  assert.equal(def.path.get(113570)?.talent.rank, 3)
  assert.equal(def.path.get(105974)?.talent.rank, 2)
  assert.match(planNote('warrior/protection', 'pvp', 'en'), /Iron Will/)
  assert.match(planNote('rogue/combat', 'pvp', 'zh-CN'), /混合/)
})
