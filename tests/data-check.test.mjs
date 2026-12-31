import test from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import {
  aboutLoot, allowed, bySet, classChanges, fromDropTables, fromEgLink, gearToCheck, homelessEpics, hotfixes, newer, unlisted, updated,
} from '../scripts/data-check.mjs'
import { clientCatalog, hiddenFromJournal } from '../src/catalog.ts'

// Invented items, creatures and hotfixes. No request leaves this computer.
test('正式服构建按最后一段编号比较', () => {
  assert.equal(newer('1.60.2.80001', '1.60.1.80000'), true)
  assert.equal(newer('1.60.1.80000', '1.60.1.80000'), false)
})

test('robots.txt 以最长的匹配规则为准，只看面向所有程序的一组', () => {
  const rules = 'User-agent: *\nDisallow: /\nAllow: /api/\nDisallow: /api/*/old$\n\nUser-agent: other\nDisallow: /api/\n'
  assert.deepEqual(['/api/new', '/api/x/old', '/api/x/older', '/page'].map((path) => allowed(rules, path)),
    [true, false, true, false])
  assert.equal(allowed('User-agent: other\nUser-agent: *\nDisallow: /a', '/a/b'), false)
  assert.equal(allowed('', '/a'), true)
})

test('热修按日期和标题拆成条目，只留下提到副本、首领或掉落的', () => {
  const post = `<h2>Hotfixes</h2><p><strong>March 5, 2027</strong></p>
    <p><strong>Classes</strong></p><ul><li>Mage<ul><li>Sparks fly further.</li></ul></li></ul>
    <p><strong>Items</strong></p><ul><li>Gilded Boxes hold loot &amp; coins.</li></ul>
    <p><strong>World</strong></p><ul><li>The gate of the Training Hall opens.<ul><li>Twice a day.</li></ul></li></ul>
    <p><strong>March 4, 2027</strong></p>
    <p><strong>Dungeons and Raids</strong></p><ul><li>Doors<ul><li>They creak.</li></ul></li></ul>`
  const all = hotfixes(post)
  assert.deepEqual(all.map((e) => e.date), ['2027-03-05', '2027-03-05', '2027-03-05', '2027-03-04'])
  assert.deepEqual(aboutLoot(all, ['The Training Hall', 'Mage Tutor']).map((e) => [...e.path, e.text]), [
    ['Items', 'Gilded Boxes hold loot & coins.'],
    ['World', 'The gate of the Training Hall opens.', 'Twice a day.'],
    ['Dungeons and Raids', 'Doors', 'They creak.'],
  ])
})

test('公开掉落记录只列出清单里没有的首领掉落，不列世界掉落、任务物品和单次记录', () => {
  const eg = fromEgLink({
    sources: {
      'npc:11|group': { items: { 101: { drops: 3 }, 102: { drops: 2 }, 103: { drops: 1 }, 104: { drops: 4, quest: true } } },
      'npc:11|spell:8613': { items: { 105: { drops: 9 } } },
    },
    rolls: { 'encounter:2|threshold:2': { items: { 106: { drops: 2 } } } },
  })
  const bucket = (items) => ({ buckets: { 1: { items }, 5: { items } } })
  const tables = fromDropTables({
    mobs: {
      11: bucket({ 101: { drops: 1 }, 107: { drops: 5 }, 300001: { drops: 1 }, 30001: { drops: 1 } }),
      12: bucket({ 107: { drops: 1 } }), 13: bucket({ 107: { drops: 1 } }), 14: bucket({ 107: { drops: 1 } }),
    },
  })
  const bosses = [{ encounter: 1, npcs: [11], items: [102] }, { encounter: 2, npcs: [21], items: [] }]
  const quality = (item) => (item < 1000 ? 3 : undefined)
  assert.deepEqual(unlisted({ ...eg, tables }, bosses, quality), [
    { encounter: 1, item: 101, seen: { 'EG Link': 3, tables: 2 } },
    { encounter: 2, item: 106, seen: { 'EG Link rolls': 2 } },
    { encounter: 1, item: 300001, seen: { tables: 2 } },
  ])
  assert.deepEqual(unlisted(eg, bosses, () => 2), [])
})

test('已知世界掉落集中出现在同一首领名下时，仍保留其他候选物品', () => {
  const items = [2564, 13006, 13008, 13013, 13053, 13066, 13118, 13130, 300001]
  const records = { tables: items.map((item) => ({ encounter: 1084, item, drops: 4 })) }
  const bosses = [{ encounter: 1084, npcs: [], items: [] }]
  assert.deepEqual(unlisted(records, bosses, () => 3), [{ encounter: 1084, item: 300001, seen: { tables: 4 } }])
})

test('联网部分用虚构的回应走一遍：同一次掉落的拾取和掷骰不相加，不同版本的记录相加', () => {
  const boss = clientCatalog.find((b) => b.npc && !hiddenFromJournal(b.encounter))
  const items = (...ids) => ({ items: Object.fromEntries(ids.map((id) => [id, { drops: 1 }])) })
  const windows = { ['npc:' + boss.npc + '|group']: items(900001, 900002) }
  const rolls = { ['encounter:' + boss.encounter + '|threshold:2']: items(900001, 900002) }
  const answers = {
    '/latest': { version: '1.60.1.99999998', created_at: '2027-03-05T08:00:00Z' },
    '/2403040.json': { post_stream: { posts: [{ cooked: '<p>March 5, 2027</p><p>Items</p><ul><li>A chest opens.</li></ul><p>Classes</p><ul><li>Mage<ul><li>Sparks fly.</li></ul></li></ul>' }] } },
    '/index.json': { products: { wowf: { '1.60.1.1': { loot: {} }, '1.60.1.99999998': { loot: {} }, '1.60.1.99999999': { loot: {} } } } },
    '99999998/loot.json': { sources: windows, rolls },
    '99999999/loot.json': { sources: { ['npc:' + boss.npc]: items(900001) } },
    '/shared.json': { mobs: {} },
    '/fury-warrior/bis-gear-and-stats': '<b>Updated: </b>4th Mar, 2027',
    '/bis-gear-and-stats': '<b>Updated: </b>1st Dec, 2026',
  }
  // The clock leaps, so that the pause between requests takes no time.
  const network = `
    let now = 0
    Date.now = () => (now += 1000)
    const answers = Object.entries(${JSON.stringify(answers)})
    globalThis.fetch = async (url) => {
      const found = answers.find(([end]) => url.endsWith(end))
      return new Response(JSON.stringify(found?.[1]), { status: found ? 200 : 404 })
    }`
  const { status, stdout } = spawnSync(process.execPath, [
    '--experimental-strip-types', '--import', 'data:text/javascript,' + encodeURIComponent(network), 'scripts/data-check.mjs',
  ], { encoding: 'utf8' })
  assert.match(stdout, /1\.60\.1\.99999998 since 2027-03-05/)
  assert.match(stdout, /2027-03-05 · Items · A chest opens\./)
  assert.ok(stdout.includes(boss.encounter + ' ' + boss.nameEn + ': 900001 not in our tables, EG Link 2, EG Link rolls 1\n'))
  assert.doesNotMatch(stdout, /900002|Not read/)
  // A guide that says the same day as our table is not listed.
  assert.match(stdout, /changed after we compared them\n  warrior\/fury: 2027-03-04, we compared [\d-]+ · https:\S+fury\S+\n\n/)
  // The hotfix of this story makes every mage list old, whatever its page says.
  assert.equal(stdout.match(/^  [\d-]+ mage\/\w+ · .*class changed 2027-03-05/gm).length, 3)
  assert.equal(status, 0)
})

test('没有首领的史诗装备只列团本掉落的编号段，同一套合成一行', () => {
  const row = (id, name, quality) => [id, null, name, quality]
  const dropped = Array.from({ length: 10 }, (_, i) => 900000 + i)
  const set = Array.from({ length: 5 }, (_, i) => row(901001 + i, 'Piece' + i + ' of Practice', 4))
  const gear = [
    ...dropped.map((id) => row(id, 'Dropped', 4)),
    row(900100, 'Lost Hat', 4), row(900101, 'Rare Hat', 3), row(500000, 'Old Hat', 4), ...set,
  ]
  const epics = homelessEpics(gear, { items: [], bosses: { 1: dropped } })
  assert.deepEqual(bySet(epics), ['900100 Lost Hat', '901001 to 901005 “of Practice” (5)'])
})

test('配装来源的日期表：页面或职业在我们之后改过的排出来，旧的在前', () => {
  assert.equal(updated('<p><strong>Updated: </strong>3rd Mar, 2027</p>'), '2027-03-03')
  assert.equal(updated('Last updated <!-- --><time>31 Dec 2026</time>'), '2026-12-31')
  assert.equal(updated('<p>Soon</p>'), undefined)
  assert.deepEqual(classChanges([
    { date: '2027-03-05', path: ['Classes', 'Mage'] }, { date: '2027-03-01', path: ['Classes', 'Mage', 'Fire'] },
    { date: '2027-03-06', path: ['Items', 'Rogue'] }, { date: '2027-03-06', path: ['Classes'] },
  ]), { mage: '2027-03-05' })
  const set = (id, revision) => ({ id, revision, guide: 'page of ' + id })
  const sets = [set('mage/a', '2027-03-02'), set('rogue/b', '2027-03-01'), set('mage/c', '2027-03-05'), set('rogue/d', '2027-03-03')]
  const sources = {
    'mage/a': { page: '2027-03-02' }, 'rogue/b': { page: '2027-03-04', look: ['neck', 'feet'] },
    'mage/c': { page: '2027-03-05' }, 'rogue/d': { page: '2027-03-04', look: [] },
  }
  assert.deepEqual(gearToCheck(sets, sources, { mage: '2027-03-05' }), [
    '2027-03-01 rogue/b · page changed 2027-03-04 · look at neck, feet · page of rogue/b',
    '2027-03-02 mage/a · class changed 2027-03-05 · page of mage/a',
    '2027-03-03 rogue/d · page changed 2027-03-04 · nothing stands out · page of rogue/d',
  ])
})

test('每套配装都在日期表里，要人看的写清看哪几个部位', () => {
  const load = (path) => JSON.parse(readFileSync(new URL(path, import.meta.url), 'utf8'))
  const { sets, checked } = load('../src/gear/best.json')
  const { lists } = load('../scripts/gear-sources.json')
  assert.deepEqual(Object.keys(lists).sort(), sets.map((s) => s.id).sort())
  const slots = new Set(['head', 'neck', 'shoulders', 'back', 'chest', 'wrists', 'hands', 'waist', 'legs', 'feet', 'rings', 'trinkets',
    'main hand', 'off hand', 'ranged', 'libram'])
  for (const { id, revision, supplement, supplementRevision } of sets) {
    const { page, read = {}, look } = lists[id]
    assert.ok(page >= revision, id)
    // Slots are named as long as nobody has compared the page itself.
    assert.equal(!!look, page > revision, id)
    for (const slot of look ?? []) assert.ok(slots.has(slot), id + ' ' + slot)
    for (const [url, day] of Object.entries(read)) {
      assert.match(url, /^https:\/\/(?:www\.method\.gg\/wow-forever\/class-guides|forever\.bisbeard\.com\/guides)\/[a-z0-9/-]+$/)
      assert.ok(day <= checked, id)
    }
    if (supplementRevision) assert.equal(read[supplement], supplementRevision, id)
  }
})

test('离线时只列出本地数据', () => {
  const { status, stdout } = spawnSync(
    process.execPath, ['--experimental-strip-types', 'scripts/data-check.mjs', '--offline'], { encoding: 'utf8' })
  assert.equal(status, 0)
  assert.match(stdout, /^Our snapshot: \d+\.\d+\.\d+\.\d+, \d{4}-\d\d-\d\d\n\nOur epics without a boss/)
  assert.match(stdout, /\nGear lists to compare by hand, scripts may not read their pages: \d+ of 28\n/)
})
