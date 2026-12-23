import { test } from 'node:test'
import assert from 'node:assert/strict'
import { crowdLabel, crowdNames, crowds } from '../src/crowds.ts'
import type { Roster } from '../src/analysis.ts'
import type { LogEvent } from '../src/model.ts'

const at = (...times: number[]): LogEvent[] =>
  times.map((t, i) => ({ t, kind: 'death', src: '', dst: 'p' + i, spell: '死亡' }))
const sizes = (deaths: LogEvent[], width: number, duration = 100) =>
  crowds(deaths, duration, width).map((g) => g.length)

test('时间轴上相距不到 12 像素的阵亡合成一个标记，隔开的各自一个', () => {
  assert.deepEqual(sizes(at(10, 11, 50), 1100), [2, 1])
  assert.deepEqual(sizes(at(10, 11, 50), 1200), [1, 1, 1])
  assert.deepEqual(sizes(at(10, 10, 10), 5000), [3])
  assert.deepEqual(sizes([], 1000), [])
})
test('接连阵亡连成一串，但一个标记最多盖住 36 像素', () => {
  const wave = at(...Array.from({ length: 29 }, (_, i) => 90 + i * 0.12))
  assert.deepEqual(sizes(wave, 690), [29])
  assert.deepEqual(sizes(at(...Array.from({ length: 12 }, (_, i) => 10 + i)), 1000), [4, 4, 4])
})
test('宽度未知时不合并，合并不丢人也不改顺序', () => {
  const list = at(10, 10.1, 10.2, 60)
  assert.deepEqual(sizes(list, 0), [1, 1, 1, 1])
  assert.deepEqual(crowds(list, 100, 800).flat(), list)
})
test('合并的标记写明人数和起止时间，并列出每个人', () => {
  const r = { name: (id: string) => ({ p0: '甲-乙', p1: '丙-丁' })[id] } as Roster
  assert.equal(crowdLabel(at(238.02, 246.7)), '2 人阵亡，03:58–04:06')
  assert.equal(crowdLabel(at(61.2, 61.7)), '2 人阵亡，01:01')
  assert.equal(crowdNames(at(1.5, 2), r), '00:01.500　甲-乙\n00:02.000　丙-丁')
})
