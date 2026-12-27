import assert from 'node:assert/strict'
import test from 'node:test'
import { roster } from '../src/analysis.ts'
import { effectsFor } from '../src/auras.ts'
import { evidence } from '../src/evidence.ts'
import { findEvents } from '../src/finder.ts'
import { analyze, defaults } from '../src/insights.ts'
import { preferences, setFightLocale, t } from '../src/locale.ts'
import { parseLog } from '../src/parser.ts'
import { characterName, memberMatches, namesSomebody } from '../src/playerNames.ts'
import { raidLog } from './fixture.ts'

function sample() {
  const f = parseLog(raidLog(), 'sample.txt').fights[0]
  const [a, b, c, d] = f.actors.filter((x) => x.kind === 'player')
  a.name = '晨雾-星河-PvP-CN'
  b.name = '晨雾-林间-PvP-CN'
  c.name = '飞鸟-星河-PvP-CN'
  d.name = 'Sky-Oak-Test-EU'
  return { f, a, b, c, d }
}

test('全名保留名和姓，省略服务器和地区，不更改原始角色、宠物或 NPC', () => {
  const { f, a, b, c, d } = sample()
  const pet = f.actors.find((x) => x.kind === 'pet')!
  pet.name = '模拟-宠物-甲'
  f.actors.push({ id: 'Player-standin', kind: 'other', name: '旁观-旅者-Test-EU', samples: [] })
  const before = JSON.stringify(f)
  const r = roster(f, false)
  assert.deepEqual([a,b,c,d].map((x) => r.name(x.id)), ['晨雾-星河','晨雾-林间','飞鸟-星河','Sky-Oak'])
  assert.equal(r.name('Player-standin'), '旁观-旅者')
  assert.equal(r.name(pet.id), pet.name)
  assert.equal(characterName('单名'), '单名')
  assert.equal(characterName('名-姓'), '名-姓')
  assert.equal(characterName('名字--Realm-CN'), '名字')
  assert.equal(JSON.stringify(f), before)
})

test('完全同名以编号区分，事件按角色 ID 筛选，隐藏模式不暴露真实姓名或搜索结果', () => {
  const { f, a, b } = sample()
  b.name = '晨雾-星河-Other-EU'
  const r = roster(f, false)
  assert.equal(r.name(a.id), '晨雾-星河 #1')
  assert.equal(r.name(b.id), '晨雾-星河 #2')
  for (const term of ['星河', '晨雾', '晨雾-星河', '晨雾·星河', '晨雾 星河', '晨雾星河'])
    assert.ok(memberMatches(r.name(a.id), term), term)
  assert.ok(memberMatches('Sky-Oak', 'sKy OaK'))
  assert.ok(!memberMatches('Sky-Oak', '·'))
  const hits = findEvents(f, r, { src: a.id, free: '星河' })
  assert.ok(hits.length && hits.every((e) => e.src === a.id))
  const hidden = roster(f, true)
  assert.equal(hidden.name(a.id), '队员 01')
  assert.equal(hidden.name(b.id), '队员 02')
  assert.equal(findEvents(f, hidden, { free: '星河' }).length, 0)
  assert.equal(memberMatches(hidden.name(a.id), '晨雾星河'), false)
})

test('隐藏或恢复姓名时，搜索框里只清掉指名某人的内容', () => {
  const { f } = sample()
  f.actors.find((x) => x.kind === 'pet')!.name = '小黑'
  const shown = roster(f, false)
  for (const text of ['晨雾', '雾', '星河', '晨雾·星河', '晨雾 星河 #90003', '救晨雾', 'sky', '小黑'])
    assert.ok(namesSomebody(shown, text), text)
  for (const text of ['', ' ', '#90003', '牧师', '暗影 治疗'])
    assert.equal(namesSomebody(shown, text), false, text)
  const hidden = roster(f, true)
  assert.ok(namesSomebody(hidden, '队员 01'))
  // The number of a member is part of many spell numbers.
  for (const text of ['晨雾', '#90003', '1269532']) assert.equal(namesSomebody(hidden, text), false, text)
})

test('事件、统计与光环查询支持姓名连写，也能与技能编号同时使用', () => {
  const { f } = sample()
  const shown = roster(f, false)
  const hidden = roster(f, true)
  for (const text of ['队员20-测试甲', '队员20测试甲', '队员20·测试甲', '队员20 测试甲']) {
    const query = { ...defaults(f), text, group: 'src' as const }
    // The last member in the fixture dies after eight hits of 100.
    assert.equal(analyze(f, shown, query).total.value, 800)
    assert.equal(analyze(f, hidden, query).total.value, 0)
    assert.equal(effectsFor(f, shown, 'team', text + ' #90003').length, 1)
    assert.equal(effectsFor(f, hidden, 'team', text + ' #90003').length, 0)
    const events = findEvents(f, shown, { free: text + ' #90003' })
    assert.ok(events.length)
    assert.equal(findEvents(f, hidden, { free: text + ' #90003' }).length, 0)
  }
})

test('简繁英切换时保留姓名原文，包括与技能同名的姓氏和组合提示', () => {
  const { f, a } = sample()
  a.name = '猎人-腐蚀术-PvP-CN'
  try {
    setFightLocale(f)
    for (const locale of ['zh-CN','zh-TW','en'] as const) {
      preferences(locale, false)
      const shown = roster(f, false).name(a.id)
      assert.equal(shown, '猎人-腐蚀术')
      assert.equal(t(shown), shown)
      assert.ok(t(shown + ' · 伤害').startsWith(shown + ' · '))
      if (locale === 'zh-TW') assert.equal(t(shown + ' · 伤害'), shown + ' · 傷害')
    }
  } finally {
    setFightLocale()
    preferences('zh-CN', false)
  }
})

test('助手按全名和唯一姓氏匹配，先处理完整拼写，再匿名化简称和同名成员', () => {
  const { f, a, b, c, d } = sample()
  for (const [word, actor] of [
    [a.name, a], ['晨雾-星河', a], ['晨雾 星河', a], ['晨雾·林间', b],
    ['林间', b], ['飞鸟星河', c], ['飞鸟', c], ['SKY-oak', d], ['oak', d],
  ] as const) {
    const x = evidence(f, {}, word + ' 的输出')
    assert.deepEqual(x.selected.map((p) => p.id), [actor.id], word)
    assert.ok(x.preview.split('\n')[0].includes(x.r.name(actor.id)))
    assert.doesNotMatch(x.preview, /晨雾|星河|飞鸟|林间|PvP-CN|sky|oak|Player-/i)
  }
  const both = evidence(f, {}, '晨雾和星河的承伤')
  assert.equal(both.selected.length, 0)
  assert.doesNotMatch(both.preview, /晨雾|星河/)
  assert.match(both.preview, /同名成员/)
  const masked = evidence(f, {}, '飞鸟-星河的输出', true)
  assert.equal(masked.selected.length, 0)
  assert.doesNotMatch(masked.preview, /飞鸟|星河/)
  assert.deepEqual(evidence(f, {}, '队员 03 的输出', true).selected.map((p) => p.id), [c.id])
})
