import { test } from 'node:test'
import assert from 'node:assert/strict'
import type { Fight } from '../src/model.ts'
import { nightReport, nights } from '../src/night.ts'
import { apart, layLane, type Lane, type Piece } from '../src/nightLane.ts'
import { parseLog } from '../src/parser.ts'
import { laterLog, nightLog, raidLog } from './fixture.ts'

const read = (text: string) => ({ file: 'evening.txt', ...parseLog(text, 'evening.txt') })
const [wipe] = read(raidLog(20)).fights
const [long] = nights([read(nightLog())]).map(nightReport)
const [later] = nights([read(laterLog())]).map(nightReport)
const pull = (time: string, seconds: number, more: Partial<Fight> = {}): Fight => ({
  ...wipe, id: time + more.encounter, started: '2026-01-07T' + time, duration: seconds, ...more,
})
const report = (...fights: Fight[]) => nightReport(nights([{ file: wipe.file, fights }])[0])

// Every pair of neighbours keeps a pixel, and all of them stay on the lane.
function tidy(pieces: Piece[], width: number) {
  const list = [...pieces].sort((a, b) => a.x - b.x)
  for (const [i, { x, w }] of list.entries()) {
    assert.ok(x >= 0 && w >= 1 && x + w <= width, JSON.stringify({ x, w, width }))
    if (i) assert.ok(x > list[i - 1].x + list[i - 1].w, 'touches the block before: ' + x)
  }
}

test('时间线上每次开怪至少 4 像素宽，互不相碰，不超出两端', () => {
  assert.deepEqual(apart([{ x: 0, w: 1 }, { x: 1, w: 1 }, { x: 40, w: 20 }], 100), [
    { x: 0, w: 4 },
    { x: 5, w: 4 },
    { x: 40, w: 20 },
  ])
  // At the end they move back, and a long block gives way before the others get narrower.
  assert.deepEqual(apart([{ x: 60, w: 39 }, { x: 99, w: 1 }], 100), [
    { x: 60, w: 35 },
    { x: 96, w: 4 },
  ])
  const crowd = apart(Array.from({ length: 60 }, (_, i) => ({ x: i, w: 1 })), 120)
  tidy(crowd, 120)
  assert.ok(crowd.every((piece) => piece.w === 1))
  for (const width of [240, 330, 700, 1116])
    for (const night of [long, later]) {
      const { attempts } = layLane(night, width, 'zh-CN')
      assert.equal(attempts.length, night.pulls.length)
      tidy(attempts, width)
      assert.ok(attempts.every((a) => a.w >= 4))
    }
})

test('同时开打的两队各占一行，前后开打的仍在一行', () => {
  const other = { encounter: 3484, mapId: 3052 }
  const both = report(pull('20:00:00.000', 300), pull('20:02:00.000', 300, other), pull('20:10:00.000', 300))
  const { tracks, attempts } = layLane(both, 900, 'zh-CN')
  assert.equal(tracks, 2)
  assert.deepEqual(attempts.map((a) => a.track), [0, 1, 0])
  // The number is the one of the table, not the place on the lane.
  assert.deepEqual(attempts.map((a) => a.number), [1, 1, 2])
  assert.equal(layLane(long, 900, 'zh-CN').tracks, 1)
})

test('头像和名字只在放得下时出现，挤的时候先收名字再收头像', () => {
  const faces = (lane: Lane) => lane.runs.filter((run) => run.face).length
  const named = (lane: Lane) => lane.runs.flatMap((run) => run.name || [])
  const wide = layLane(long, 1116, 'zh-CN')
  assert.deepEqual(named(wide), ['索尼娅·暗影之谷'])
  assert.deepEqual(named(layLane(long, 1116, 'en')), ['Sonya Darkhallow'])
  assert.deepEqual(named(layLane(long, 1116, 'zh-TW')), ['宋雅‧暗聖'])
  const narrow = layLane(long, 300, 'zh-CN')
  assert.ok(faces(narrow) < faces(wide))
  for (const lane of [wide, narrow]) {
    const shown = lane.runs.filter((run) => run.face)
    for (const [i, run] of shown.entries()) if (i) assert.ok(run.x >= shown[i - 1].x + 26)
    // A line under the face joins several pulls in a row, and a single one needs none.
    for (const run of lane.runs) assert.equal(run.rule, run.row.pulls.length > 1)
  }
  assert.deepEqual(wide.raids.map((raid) => raid.name), ['深穴'])
  assert.deepEqual(layLane(later, 1116, 'en').raids.map((raid) => raid.name), ['The Barrow Deeps'])
})

test('时间刻度写头尾和整点，不挨着头尾，也不重复头尾', () => {
  const texts = (lane: Lane) => lane.ticks.map((tick) => tick.text)
  assert.deepEqual(texts(layLane(long, 1116, 'zh-CN')), [
    '19:30', '20:00', '20:30', '21:00', '21:30', '22:00', '22:36',
  ])
  for (const width of [240, 700, 1116])
    for (const night of [long, later]) {
      const { ticks } = layLane(night, width, 'zh-CN')
      assert.deepEqual([ticks[0].x, ticks.at(-1)!.x], [0, width])
      for (const [i, tick] of ticks.entries()) if (i) assert.ok(tick.x - ticks[i - 1].x >= 48)
      assert.equal(new Set(texts(layLane(night, width, 'zh-CN'))).size, ticks.length)
    }
  // From 20:14:10 to 20:15:46 the round minute reads like the end.
  assert.deepEqual(texts(layLane(report(pull('20:14:10.000', 96)), 900, 'zh-CN')), ['20:14', '20:15'])
})

test('小怪、没有记录和最长脱战都落在自己的时刻', () => {
  const lane = layLane(later, 1080, 'zh-CN')
  const at = (ms: number) => Math.round(((ms - later.from) / (later.to - later.from)) * 1080)
  assert.deepEqual(lane.unlogged.map(({ x, w }) => [x, x + w]), later.unlogged.map((s) => [at(s.from), at(s.to)]))
  assert.deepEqual([lane.idle!.x, lane.idle!.x + lane.idle!.w], [at(later.idle!.from), at(later.idle!.to)])
  assert.equal(lane.trash.length, later.trash.length)
  assert.ok(layLane(later, 240, 'zh-CN').trash.every((piece) => piece.w >= 3))
  assert.equal(layLane(long, 1080, 'zh-CN').idle, undefined)
})
