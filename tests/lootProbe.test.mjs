import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { fixture, probeFixture, probeRecord } from './itemCache.mjs'
import { loadClientNames, readItemCache, nameRevision } from '../src/lootCache.ts'
import { bossLoot, lootCount, lootTerms } from '../src/loot.ts'
import { lootData } from '../src/lootData.ts'
import { loadProbe, readProbe, probeFile, probeLimit } from '../src/lootProbe.ts'

const target = 'zhTW:278990:4:72:INVTYPE_TRINKET:237378:4:0:測試物品'
const parse = (input) => readProbe(new TextEncoder().encode(input).buffer)
const file = (extra, locale) => new File([probeFixture(extra, locale)], probeFile)

test('核对文件只读限定变量，拒绝错误版本、超大文件和额外语句', async () => {
  const text = probeFixture([target])
  const parsed = parse('\ufeff\r\n' + text + '\r\n')
  assert.equal(parsed.names['zh-TW'].get(278990), '測試物品')
  assert.equal(parsed.names['zh-CN'].size, 0)
  const former = parse(probeFixture([target, 'zhTW:13164:3:61:INVTYPE_TRINKET:134084:4:0:龍鱗之心']))
  assert.deepEqual(former.names, parsed.names)
  assert.throws(() => parse(text.replace('71542', '71427')), /build/)
  assert.throws(() => parse(text.replace('ForeverLensProbeDB', 'ForeverLensDB')), /file/)
  assert.throws(() => parse(text + '\nprint(1)'), /file/)
  assert.throws(() => parse(text + '\n' + text), /file/)
  assert.throws(() => readProbe(new Uint8Array([255]).buffer))
  await assert.rejects(loadProbe(new File([text], 'other.lua')), /file/)
  await assert.rejects(loadProbe(new File([new Uint8Array(probeLimit + 1)], probeFile)), /file/)
})

test('物品元数据和对照语言必须一致，不接受旧版图腾、未译名或冲突记录', async () => {
  for (const bad of [
    'zhTW:22345:3:62:INVTYPE_RELIC:134920:4:9:重生圖騰',
    ...[':3:72:', ':4:70:'].map((v) => target.replace(':4:72:', v)),
    target.replace('278990', '999999'), target.replace('TRINKET', 'HEAD'),
    target.replace('237378', '134229'), target.replace(':4:0:', ':2:0:'),
    target.replace('測試物品', 'Test'), target.replace('測試', '[測試]'),
    target.replace('測試', '\u202e測試'), target.replace('測試', '測試|r'),
    target.replace('測試', '測試"'), target.replace('測試', '<測試>'),
  ]) assert.throws(() => parse(probeFixture([bad])), /item|file/)
  assert.throws(() => parse(probeFixture([target, target])), /item/)
  assert.equal(readItemCache(fixture(3, [[22345, '重生圖騰', 0]]), 'zh-TW').additions.size, 0)
  await assert.rejects(loadClientNames(file([target]), 'zh-CN'), /locale/)
  const swapped = probeFixture([target], 'zhCN').replaceAll('zhCN', 'zhTW')
  await assert.rejects(loadClientNames(new File([swapped], probeFile), 'zh-TW'), /locale/)
  assert.equal(nameRevision(), 0)
})

test('每个缺名的物品都能写进核对文件再读回来', () => {
  const lua = readFileSync('addon/ForeverLensProbe/Probe.lua', 'utf8')
  for (const [locale, at, language] of [['zhCN', 1, 'zh-CN'], ['zhTW', 3, 'zh-TW']]) {
    const gaps = lootData.items.filter((row) => !row[at]).map(([id]) => id)
    const listed = lua.match(new RegExp(locale + ' = \\{([\\d,\\s]+)\\}'))[1].split(',').map(Number)
    assert.deepEqual(listed.filter(Boolean), gaps)
    const { names } = parse(probeFixture(gaps.map((id) => probeRecord(id, locale, '測試物品')), locale))
    for (const id of gaps) assert.equal(names[language].get(id), '測試物品')
  }
})

test('拾取记录按来源去重，拒绝其他副本、首领或单位，不增加正式掉落', () => {
  const drop = 'event:2959:3312:273031'
  const { drops } = parse(probeFixture([drop, drop, 'history:2959:3312:273031',
    'unit:2959:246931:918', 'journal:2959:3312:919']))
  assert.deepEqual([...drops.get(273031)], ['event', 'history'])
  assert.deepEqual([...drops.get(918)], ['unit'])
  assert.deepEqual([...drops.get(919)], ['journal'])
  const { fight, drops: empty } = parse(probeFixture(['kill:2959:3312', 'member:2959:3312:246931']))
  assert.ok(fight.seen && fight.killed && empty.size === 0)
  assert.deepEqual([...fight.creatures], [246931])
  assert.throws(() => parse(probeFixture(['member:2959:3312:246931'])), /source/)
  assert.throws(() => parse(probeFixture(['fight:2959:3312', 'member:2959:3312:246931::1'])), /source/)
  assert.equal(lootCount(3312), 0)
  for (const bad of ['unit:2959:3312:1', 'event:2959:246931:1', 'event:2959:3303:1',
    'event:2958:3312:1', 'unit:2959:246931:0', 'item:2959:3312:1', 'event:2959:3312:123:any'])
    assert.throws(() => parse(probeFixture([bad])), /source/)
})

test('补名只影响同语言空缺和本窗口搜索，跨文件冲突整批拒绝', async () => {
  assert.equal(await loadClientNames(file([target]), 'zh-TW'), 1)
  assert.equal(await loadClientNames(file([target]), 'zh-TW'), 0)
  assert.equal(nameRevision(), 1)
  assert.ok(lootTerms(3488).includes('測試物品'))
  assert.equal(bossLoot(3488, 'zh-TW').find((r) => r.id === 278990).name, '測試物品')
  assert.equal(bossLoot(3488, 'zh-CN').find((r) => r.id === 278990).name, 'Left Tusk of Umbrinoth')
  await assert.rejects(loadClientNames(file([
    'zhTW:22345:3:62:INVTYPE_RELIC:134920:4:9:測試圖騰', target.replace('物品', '衝突'),
  ]), 'zh-TW'), /conflict/)
  assert.ok(!lootTerms(3759).includes('測試圖騰'))
  const cn = target.replace('zhTW', 'zhCN').replace('測試', '测试')
  assert.equal(await loadClientNames(file([cn], 'zhCN'), 'zh-CN'), 1)
  assert.equal(bossLoot(3488, 'zh-CN').find((r) => r.id === 278990).name, '测试物品')
  assert.equal(bossLoot(3488, 'zh-TW').find((r) => r.id === 278990).name, '測試物品')
})
