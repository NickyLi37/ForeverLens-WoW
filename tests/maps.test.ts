import { createHash } from 'node:crypto'
import { readdirSync } from 'node:fs'
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { floorFrame, mapForEncounter, mapOptions, mapPosition, screenRect } from '../src/maps.ts'
import { projection } from '../src/scene.ts'
import { parseLog } from '../src/parser.ts'
import { raidLog } from './fixture.ts'

const close = (a: number, b: number) => assert.ok(Math.abs(a - b) < 1e-8, a + ' != ' + b)
test('地图目录覆盖三个团本全部 23 个遭遇，海加尔按遭遇分为四层', () => {
  for (const [first, last, map] of [
    [3483, 3491, 3052],
    [3337, 3349, 2981],
    [1084, 1084, 249],
  ]) {
    for (let i = first; i <= last; i++) {
      const m = mapForEncounter(i)!
      assert.equal(m.map, map)
      assert.equal(
        readFileSync(new URL('../art/maps/' + m.id + '.webp', import.meta.url)).toString(
          'ascii',
          8,
          12,
        ),
        'WEBP',
      )
    }
  }
  assert.deepEqual(
    [3338, 3345, 3346, 3348, 3349].map((i) => mapForEncounter(i)?.id),
    [1029811, 1029812, 1029812, 1029813, 1029814],
  )
  assert.equal(mapForEncounter(999999), undefined)
})
test('世界 X 增大向北，Y 增大向西，北西与东南角落到地图两端', () => {
  for (const enc of [1084, 3337, 3346, 3487, 475, 269, 3068]) {
    const m = mapForEncounter(enc)!,
      [minX, minY, maxX, maxY] = m.world
    assert.deepEqual(mapPosition(m, { x: maxX, y: maxY }), { u: 0, v: 0 })
    assert.deepEqual(mapPosition(m, { x: minX, y: minY }), { u: 1, v: 1 })
    const a = mapPosition(m, { x: minX + 10, y: minY + 15 })
    close(a.u, 1 - 15 / (maxY - minY))
    close(a.v, 1 - 10 / (maxX - minX))
  }
})
test('缩放、平移和不同窗口宽度下，人物与地图落在同一像素坐标', () => {
  const m = mapForEncounter(3346)!
  const center = { x: -5365, y: 3707 },
    p = { x: center.x + 13, y: center.y - 15 }
  const uv = mapPosition(m, p)
  for (const [w, h, z] of [
    [850, 515, 1],
    [450, 360, 2.3],
    [1920, 1080, 0.7],
  ]) {
    const camera = { ...floorFrame(m), x: -center.y, y: -center.x, w: 84, h: 60 }
    const { scale, pos, viewport } = projection(w, h, camera, z, { x: 130, y: -95 })
    const image = screenRect(m, pos)
    close(image.x + uv.u * image.w, pos(p).x)
    close(image.y + uv.v * image.h, pos(p).y)
    close(pos(p).x - pos(center).x, 15 * scale)
    close(pos(p).y - pos(center).y, -13 * scale)
    close(pos({ x: -viewport.y, y: -viewport.x }).x, w / 2)
    close(pos({ x: -viewport.y, y: -viewport.x }).y, h / 2)
  }
})
test('重叠楼层优先看首领和子区域，跳过演示、坐标缺失、地图冲突及越界战斗', () => {
  const f = parseLog(raidLog(), 'test.txt').fights[0]
  f.mapId = 2981
  f.encounter = 3346
  for (const a of f.actors)
    for (const p of a.samples) {
      p.x = -5365
      p.y = 3707
    }
  assert.equal(mapOptions(f).selected?.id, 1029812)
  assert.equal(mapOptions({ ...f, encounter: 0, subzone: '渊林' }).selected?.id, 1029812)
  assert.equal(mapOptions({ ...f, encounter: 0, subzone: undefined }).selected, undefined)
  assert.equal(mapOptions({ ...f, file: '示例团本.txt' }).selected, undefined)
  assert.equal(mapOptions({ ...f, actors: [] }).selected, undefined)
  assert.equal(mapOptions({ ...f, mapId: 3052 }).selected, undefined)
  for (const a of f.actors)
    for (const p of a.samples) {
      p.x = 0
      p.y = 0
    }
  assert.equal(mapOptions(f).selected, undefined)
})
test('旧日志五人本按遭遇匹配，奥卡兹监狱重叠区域区分楼层', () => {
  for (const [id, floor] of [
    [593, 219],
    [600, 219],
    [3449, 1030391],
    [3453, 1030391],
    [3403, 1029941],
    [3410, 1029941],
    [3415, 1029941],
    [3418, 1029942],
    [3409, 1029942],
  ])
    assert.equal(mapForEncounter(id)?.id, floor)
})
test('地图资源与清单中列出的摘要一致', () => {
  const folder = new URL('../art/maps/', import.meta.url)
  const { files } = JSON.parse(readFileSync(new URL('sources.json', folder), 'utf8')) as {
    files: { file: string; sha256: string }[]
  }
  assert.equal(files.length, 28)
  assert.deepEqual(
    files.map((x) => x.file).sort(),
    readdirSync(folder)
      .filter((x) => x.endsWith('.webp'))
      .sort(),
  )
  for (const { file, sha256 } of files)
    assert.equal(
      createHash('sha256')
        .update(readFileSync(new URL(file, folder)))
        .digest('hex'),
      sha256,
      file,
    )
})
