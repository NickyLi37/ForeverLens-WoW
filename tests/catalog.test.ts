import assert from 'node:assert/strict'
import test from 'node:test'
import { readFileSync, existsSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { catalog, clientCatalog, identifyBoss, encounterEntry, dungeonName, zoneArtKey } from '../src/catalog.ts'
import { bossNames } from '../src/clientNames.ts'
import { parseLog } from '../src/parser.ts'
import { raidName } from '../src/art.ts'

const art = new URL('../art/', import.meta.url)
const manifest = JSON.parse(readFileSync(new URL('manifest.json', art), 'utf8'))
test('32 个副本的裁切参数有效，本地素材模式验证原图和 21 张宽屏版', () => {
  const index = JSON.parse(readFileSync(new URL('banners/index.json', art), 'utf8'))
  const prompts = JSON.parse(readFileSync(new URL('banners/prompts.json', art), 'utf8'))
  const zones = [...new Set(catalog.map((e) => zoneArtKey(e.zone)!))]
  assert.deepEqual(Object.keys(index).sort(), [...zones].sort())
  const hashes = new Set<string>()
  const image = (name: string) => {
    const buf = readFileSync(new URL('banners/' + name + '.webp', art))
    assert.equal(buf.toString('ascii', 0, 4), 'RIFF')
    assert.equal(buf.toString('ascii', 8, 16), 'WEBPVP8 ', name + ' must be opaque')
    const digest = createHash('sha256').update(buf).digest('hex')
    assert.equal(hashes.has(digest), false, 'unrelated duplicate ' + name)
    hashes.add(digest)
    return [buf.readUInt16LE(26) & 16383, buf.readUInt16LE(28) & 16383]
  }
  for (const zone of zones) {
    const b = index[zone]
    assert.ok(
      b.id > 0 && b.top >= 0 && b.bottom <= 1 && b.top < b.bottom && b.focus >= 0 && b.focus <= 100,
    )
    assert.deepEqual(image(zone), [b.width, b.height])
    assert.equal(!!prompts[zone], b.width <= 1024)
    if (prompts[zone]) {
      const [w, h] = image('wide/' + zone)
      assert.ok(w >= 1920 && w / h >= 2.6 && w / h <= 3.5, zone + ' ' + [w, h])
    }
  }
  assert.equal(hashes.size, 53)
  assert.equal(zoneArtKey('海加尔山'), '2981')
  assert.equal(zoneArtKey('黑上'), '229-upper')
  assert.equal(zoneArtKey('黑下'), '229')
})
test('无限客户端的三团本与地下城使用独立遭遇 ID，检查已安装的素材清单', () => {
  assert.equal(new Set(catalog.map((e) => e.encounter)).size, 267)
  assert.equal(clientCatalog.length, 268)
  assert.equal(catalog.length, 267)
  assert.equal(new Set(catalog.map((e) => e.zone)).size, 32)
  assert.deepEqual(
    [3052, 2981, 249, 329, 2959].map((map) => catalog.filter((e) => e.mapId === map).length),
    [9, 13, 1, 20, 8],
  )
  assert.equal(catalog.filter((e) => e.raid).length, 23)
  for (const row of catalog) {
    assert.ok(row.name && row.nameEn && row.zone && row.zoneEn)
    assert.equal(encounterEntry(row.encounter), row)
    assert.equal(zoneArtKey(row.zone), zoneArtKey(row.zoneEn))
    assert.ok(manifest.urls['boss/' + row.encounter])
    assert.ok(manifest.urls['zones/' + zoneArtKey(row.zone)])
    assert.ok(['wcl', 'journal', 'model'].includes(row.iconKind))
    assert.doesNotMatch(manifest.urls['boss/' + row.encounter], /\/icons\/large\//)
    const portrait = manifest.portraits['boss/' + row.encounter]
    if (portrait) {
      assert.equal(row.iconKind, 'model')
      assert.equal(portrait.build, '1.60.1.71542')
      const unit = ({ 3478: 260213, 3479: 260274 } as Record<number, number>)[row.encounter] ?? row.npc!
      assert.ok(portrait.display[unit]?.length, 'Client model for ' + row.encounter)
    }
  }
  for (const key of Object.keys(manifest.urls)) {
    const png = new URL(key + '.png', art)
    const jpeg = new URL(key + '.jpg', art)
    const webp = new URL(key + '.webp', art)
    const files = [png, jpeg, webp].filter(existsSync)
    assert.equal(files.length, 1, key)
    const bytes = readFileSync(files[0])
    if (manifest.textures[key] || manifest.portraits[key]) {
      assert.equal(files[0], webp, key)
      assert.equal(bytes.toString('ascii', 0, 4), 'RIFF', key)
      assert.equal(bytes.toString('ascii', 8, 12), 'WEBP', key)
      assert.equal(bytes.readUInt32LE(4) + 8, bytes.length, key)
    } else assert.equal(bytes.readUInt16BE(0), existsSync(png) ? 0x8950 : 0xffd8, key)
  }
  for (const name of Object.values(manifest.spells)) assert.ok(manifest.urls['spell/' + name])
})
test('黑石塔共用地图 229，按遭遇区分两层，未知小怪不凭空指定楼层', () => {
  const ref = {
    mapId: 229,
    name: '?',
    zone: 'Blackrock Spire',
    result: 'kill' as const,
    encounter: 3063,
  }
  assert.equal(dungeonName(ref), '黑石塔上层')
  assert.equal(dungeonName({ ...ref, encounter: 275 }), '黑石塔下层')
  assert.equal(dungeonName({ ...ref, encounter: 3761 }), '黑石塔下层')
  assert.equal(dungeonName({ ...ref, encounter: 3070 }), '黑石塔上层')
  assert.notEqual(zoneArtKey('黑石塔上层'), zoneArtKey('黑石塔下层'))
  assert.equal(dungeonName({ ...ref, result: 'pack' }), '黑石塔')
  assert.equal(catalog.filter((x) => x.zone === '黑石塔下层').length, 10)
  assert.equal(catalog.filter((x) => x.zone === '黑石塔上层').length, 5)
})
test('WCL 名称与本地遭遇名称不同也能识别，已有 ID 优先，不误认小怪', () => {
  const ref = { mapId: 2981, result: 'kill' as const, name: 'Anara Chillwind', encounter: 0 }
  assert.equal(identifyBoss(ref)?.name, '月蚀女祭司')
  assert.equal(identifyBoss({ ...ref, encounter: 3342 })?.name, '阿拉罗的复苏')
  assert.equal(identifyBoss({ ...ref, mapId: 329 }), undefined)
  assert.equal(identifyBoss({ ...ref, result: 'pack' }), undefined)
  assert.equal(encounterEntry(2814)?.encounter, 3582)
  assert.equal(encounterEntry(2952), undefined)
})
test('合成日志检查荆棘议会、雷德和盖斯、黑龙与巴纳扎尔两种形态', () => {
  for (const [encounter, mobs] of [
    [3347, [250082, 250083, 250084, 250085]],
    [3063, [10429, 10339]],
    [1084, [10184]],
    [478, [10812, 10813]],
  ] as const) {
    const entry = encounterEntry(encounter)!
    const rows = [
      'COMBAT_LOG_VERSION,22,ADVANCED_LOG_ENABLED,1,BUILD_VERSION,1.60.1,PROJECT_ID,18',
      `ZONE_CHANGE,${entry.mapId},"模拟区域",1`,
      `ENCOUNTER_START,${encounter},"${entry.name}",1,5,${entry.mapId}`,
      ...[...mobs, 777777].map(
        (id) =>
          `SPELL_DAMAGE,Player-1,"甲",0x514,0,Creature-0-1-${entry.mapId}-9-${id}-AA,"未知单位",0xa48,0,333,"技能",4,95,95,-1,4,0,0,0,nil,nil,nil,ST`,
      ),
      `ENCOUNTER_END,${encounter},"${entry.name}",1,5,1,5000`,
    ]
    const text = rows.map((s, i) => '12/02/2026 00:00:0' + i + '.0008  ' + s).join('\n')
    const f = parseLog(text, 'generated.txt').fights[0]
    assert.equal(raidName(f), entry.zone)
    assert.deepEqual(
      f.actors.filter((a) => a.kind === 'boss').map((a) => Number(a.id.split('-')[5])),
      mobs,
    )
  }
})

test('法力怨魂只保留客户端源数据，编号和各语种别名均不进入图鉴', () => {
  const raw = clientCatalog.find((b) => b.encounter === 3312)!
  assert.equal(raw.mapId, 2959)
  assert.equal(encounterEntry(3312), undefined)
  for (const name of [raw.name, raw.nameEn, ...bossNames(3312)]) {
    for (const mapId of [2959, undefined]) {
      assert.equal(identifyBoss({ name, mapId, result: 'kill', encounter: 0 }), undefined)
    }
  }
  assert.equal(identifyBoss({ name: '大法师之影', mapId: 2959, result: 'kill', encounter: 3312 }), undefined)
  assert.deepEqual(catalog.filter((b) => b.mapId === 2959).map((b) => b.encounter),
    [3298, 3299, 3300, 3301, 3302, 3310, 3311, 3303])
})
