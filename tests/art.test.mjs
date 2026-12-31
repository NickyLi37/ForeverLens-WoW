import assert from 'node:assert/strict'
import test from 'node:test'
import { readFileSync } from 'node:fs'
import { catalog, zoneArtKey } from '../src/catalog.ts'
import { classes } from '../src/analysis.ts'
import { specArt } from '../src/specArt.ts'
import { best } from '../src/best.ts'
import { profile } from '../art/profile.mjs'
import supplies from '../src/consumables.json' with { type: 'json' }

test('构建只使用完整版美术，职业与已知消耗品都有实图', () => {
  assert.equal(profile, 'full')
  const { urls, spells } = JSON.parse(readFileSync('art/manifest.json'))
  for (const key of Object.keys(classes)) assert.ok(urls['class/' + key])
  for (const id of Object.keys(supplies)) assert.ok(urls['spell/' + spells[id]], id)
})

test('黑暗符文和恶魔符文按物品图标区分，不能共用技能图标', () => {
  const { spells, fallback } = JSON.parse(readFileSync('art/manifest.json'))
  // The two spell effects share a texture. Dark Rune (item 20520) has its own inventory art.
  assert.equal(spells[27869], 'spell_shadow_sealofkings')
  assert.equal(fallback[27869], 'item')
  assert.equal(spells[16666], 'inv_misc_rune_04') // Demonic Rune (item 12662)
})

test('插件版本与许可证匹配，团本肖像与完整原图集一致', () => {
  const pkg = JSON.parse(readFileSync('package.json'))
  const addon = 'addon/ForeverLens/'
  assert.equal(readFileSync(addon + 'LICENSE', 'utf8'), readFileSync('LICENSE', 'utf8'))
  assert.ok(readFileSync(addon + 'Core.lua', 'utf8').includes('F.version = "' + pkg.addonVersion + '"'))
  assert.ok(readFileSync(addon + 'ForeverLens.toc', 'utf8').includes('## Version: ' + pkg.addonVersion))
  // The addon refuses a part of another version, so its guides and gear lists would not open.
  for (const part of ['ForeverLens_Journal/Journal.lua', 'ForeverLens_BiS/Best.lua'])
    assert.ok(readFileSync('addon/' + part, 'utf8')
      .includes('F.built.' + part.split('/')[0] + ' = "' + pkg.addonVersion + '"'), part)
  const atlas = readFileSync(addon + 'RaidFaces.tga')
  assert.equal(atlas.length, 18 + 512 * 256 * 4)
  assert.deepEqual(atlas, readFileSync('art/raid-faces.tga'))
  assert.match(readFileSync(addon + 'NOTICE', 'utf8'), /Blizzard/)
})

test('插件安装清单覆盖 32 组场景、全部肖像与指标图标，每个纹理格都有有效图像', async () => {
  const { default: addon } = await import('../desktop/addon.cjs')
  const { entries } = addon.readPayload('addon/ForeverLens')
  const files = new Map(entries)
  assert.equal(files.size, entries.length)
  const texture = (name, width, height) => {
    const buf = files.get(name + '.tga')
    assert.ok(buf, name)
    assert.equal(buf.length, 18 + width * height * 4, name)
    assert.equal(buf[2], 2)
    assert.equal(buf.readUInt16LE(12), width)
    assert.equal(buf.readUInt16LE(14), height)
    assert.equal(buf[16], 32)
    assert.equal(buf[17], 0x28)
    return buf.subarray(18)
  }
  const zones = new Map(catalog.map((b) => [zoneArtKey(b.zone), b.raid]))
  assert.equal(zones.size, 32)
  for (const [key, raid] of zones) {
    const art = texture('Scene' + key, 512, raid ? 256 : 128)
    assert.ok(
      art.some((value, i) => i % 4 === 3 && value > 127),
      key,
    )
    assert.ok(
      art.some((value, i) => i % 4 === 0 && value !== art[0]),
      key,
    )
  }
  const checkCell = (buf, i, size) => {
    const cols = 512 / size
    const colors = new Set()
    let visible = 0
    for (let y = 0; y < size; y++)
      for (let x = 0; x < size; x++) {
        const j = ((Math.floor(i / cols) * size + y) * 512 + (i % cols) * size + x) * 4
        if (buf[j + 3] > 64) visible++
        colors.add(buf.readUInt32LE(j))
      }
    assert.ok(
      visible > 15 && colors.size > (buf.length === 512 * 128 * 4 ? 1 : 4),
      'Empty image at tile ' + i,
    )
  }
  const dungeons = [texture('DungeonFaces1', 512, 256), texture('DungeonFaces2', 512, 256)]
  for (let i = 0; i < catalog.filter((b) => !b.raid).length; i++)
    checkCell(dungeons[Math.floor(i / 128)], i % 128, 32)
  const bosses = texture('RaidFaces', 512, 256)
  for (let i = 0; i < catalog.filter((b) => b.raid).length; i++) checkCell(bosses, i, 64)
  const { urls } = JSON.parse(readFileSync('art/manifest.json'))
  const subjects = new Set()
  for (const [i, set] of best.sets.entries()) {
    const { key, height } = specArt(set.id)
    assert.equal(urls[key], 'https://wow.zamimg.com/images/tools/dragonflight-talent-calc/blizzard/talentbg-' + key.slice(6) + '.jpg')
    assert.ok(height > 12.5 && height < 70, set.id)
    subjects.add(key)
    const art = texture('Spec' + (i + 1), 512, 256)
    assert.ok(art.every((v, i) => i % 4 !== 3 || v === 255), set.id)
  }
  assert.equal(subjects.size, 28)
  assert.equal(specArt('druid/feral-tank').key, 'specs/druid-guardian')
  assert.equal(specArt('rogue/combat').key, 'specs/rogue-outlaw')
  for (let i = 1; i <= 9; i++) {
    const art = texture('Hero' + i, 512, 512)
    assert.ok(art.some((v, j) => j % 4 === 3 && v === 255))
    assert.ok(art.some((v, j) => j % 4 === 3 && v === 0))
  }
  const icons = texture('Glyphs', 512, 128)
  for (let i = 0; i < 64; i++) if (i !== 58) checkCell(icons, i, 32)
  const skin = texture('Skin', 512, 256)
  for (const x of [4, 132]) {
    let pixels = 0
    for (let y = 168; y < 238; y++)
      for (let i = x; i < x + 120; i++) if (skin[(y * 512 + i) * 4 + 3]) pixels++
    assert.ok(pixels > 900)
  }
  const mark = texture('Mark', 128, 128)
  assert.equal(mark[3], 0)
  assert.ok(mark[(64 * 128 + 64) * 4 + 3] >= 250)
  const { emblem } = await import('../desktop/emblem.mjs')
  const source = emblem(128)
  for (let i = 0; i < mark.length; i += 4) {
    assert.equal(mark[i], source.data[i + 2])
    assert.equal(mark[i + 1], source.data[i + 1])
    assert.equal(mark[i + 2], source.data[i])
    assert.equal(mark[i + 3], source.data[i + 3])
  }
})
