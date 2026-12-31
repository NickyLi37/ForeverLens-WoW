import test from 'node:test'
import assert from 'node:assert/strict'
import { bossBook, interval, isStranger, strangers } from '../src/bossBook.ts'
import { parseLog } from '../src/parser.ts'
import { hazardLog, newRaidLog } from './fixture.ts'

const { fights } = parseLog(newRaidLog(), 'spring.txt')
const pulls = fights.filter((f) => f.encounter === 3990)

test('图鉴里没有的首领按日志里的名字建一页，已有的首领不重复', () => {
  assert.equal(pulls.length, 3)
  assert.deepEqual(
    strangers([...fights].reverse()).map((b) => [b.zone, b.encounter, b.name, b.raid]),
    [
      ['春季新团本', 3990, '试炼守卫', true],
      ['春季新团本', 3991, '试炼领主', true],
    ],
  )
  const known = parseLog(hazardLog(), 'known.txt').fights
  assert.deepEqual([known.some(isStranger), strangers(known)], [false, []])
  // Trash has no page.
  assert.equal(isStranger({ ...pulls[0], result: 'pack' }), false)
})

test('技能表把几次尝试合起来算：次数含被打断的，写间隔、人数、伤害、阵亡、打断和驱散', () => {
  const rows = bossBook(pulls)
  const facts = Object.fromEntries(
    rows.map((x) => [
      x.spell,
      [x.casts, x.gap?.map((n) => Math.round(n)), x.people, x.damage, x.deaths, x.kicked, x.dispelled],
    ]),
  )
  assert.deepEqual(facts, {
    雷鸣震击: [13, [20, 20], 20, 13 * 20 * 400 + 6 * 3000, 6, 0, 0],
    // Five, eight and eight casts. Every third one came through.
    暗影飞箭: [21, [12, 12], 1, 5 * 1200, 0, 16, 0],
    灼热标记: [undefined, [30, 30], 3, 0, 0, 0, 8],
    熔火池: [undefined, undefined, 1, 9 * 200, 0, 0, 0],
    治疗波: [3, undefined, 0, 0, 0, 3, 0],
    狂怒: [undefined, undefined, 0, 0, 0, 0, 0],
  })
  const by = Object.fromEntries(rows.map((x) => [x.spell, x.by]))
  assert.deepEqual(by.治疗波, ['试炼侍从'])
  assert.deepEqual(by.雷鸣震击, ['试炼守卫'])
  assert.deepEqual(by.熔火池, [])
})

test('引导技能在日志里一开始就算放出，被打断的不再多算一次', () => {
  const guard = pulls[0].actors.find((a) => a.kind === 'boss')!.id
  const member = pulls[0].actors.find((a) => a.kind === 'player')!.id
  const calm = { spell: '宁静', spellId: 1700009, src: guard, dst: '' }
  const row = bossBook([{
    ...pulls[0],
    events: [
      ...pulls[0].events,
      { ...calm, t: 61, kind: 'cast' as const },
      { ...calm, t: 63, kind: 'interrupt' as const, src: member, dst: guard, spell: '法术反制', spellId: 2139, extra: '宁静', extraId: 1700009 },
    ].sort((a, b) => a.t - b.t),
  }]).find((x) => x.spell === '宁静')!
  assert.deepEqual([row.casts, row.kicked, row.by], [1, 1, ['试炼守卫']])
})

test('每行带着它在每次尝试里第一次出现的时间，最近的一次在前', () => {
  const row = (name: string) => bossBook(pulls).find((x) => x.spell === name)!
  assert.deepEqual(row('暗影飞箭').seen.map((s) => [s.fight.id, s.t]), [
    [pulls[2].id, 8], [pulls[1].id, 8], [pulls[0].id, 8],
  ])
  // The first pull ended before it could come.
  assert.deepEqual(row('狂怒').seen.map((s) => [s.fight.id, s.t]), [[pulls[2].id, 90], [pulls[1].id, 90]])
})

test('间隔稳定时只写一个数，不稳定时写从多少到多少，次数多时去掉两头的一成', () => {
  assert.equal(interval([]), undefined)
  assert.deepEqual(interval([30, 30.4, 29.8, 95]), [30, 30])
  assert.deepEqual(interval([10, 41, 10, 41]), [10, 41])
  assert.deepEqual(interval([2, ...Array(9).fill(20), ...Array(9).fill(40), 200]), [20, 40])
})
