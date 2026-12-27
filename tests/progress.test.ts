import { test } from 'node:test'
import assert from 'node:assert/strict'
import { briefData } from '../src/brief.ts'
import { progressNote, progressOf, progressText } from '../src/progress.ts'
import { parseLog } from '../src/parser.ts'
import type { Fight } from '../src/model.ts'
import { raidLog } from './fixture.ts'

const [base] = parseLog(raidLog(20), 'simulation.txt').fights
const boss = base.actors.find((a) => a.kind === 'boss')!
const striker = base.actors.find((a) => a.kind === 'player')!
const swing = base.events.find((e) => e.damage)!
type Health = [t: number, share: number]
let serial = 0
/** One attempt. `bosses` maps an NPC ID to its health samples. */
function pull(bosses: Record<number, Health[]>, change: Partial<Fight> = {}, spared: number[] = []) {
  const units = Object.entries(bosses).map(([npc, samples]) => ({
    ...boss,
    id: 'Creature-0-9000-2981-10001-' + npc + '-00000000AA',
    name: '首领' + npc,
    samples: samples.map(([t, v]) => ({ t, hp: Math.round(v * 1000), max: 1000, x: 0, y: 0, facing: 0 })),
  }))
  return {
    ...base,
    id: 'pull-' + ++serial,
    encounter: 9950,
    name: '试炼首领',
    result: 'wipe' as const,
    duration: 100,
    actors: [striker, ...units],
    events: units
      .filter((u) => !spared.includes(+u.id.split('-')[5]))
      .map((u) => ({ ...swing, t: 1, src: striker.id, dst: u.id, damage: striker.id })),
    ...change,
  } as Fight
}
const words = (f: Fight, all: Fight[], en = false) => {
  const p = progressOf(all).get(f.id)
  return p && Object.values(progressText(p, en)).filter(Boolean).join(' ')
}
const note = (f: Fight, all: Fight[], en = false) => progressNote(progressOf(all).get(f.id)!, en)

test('单个首领取全场最低血量，回血不改，最低的一次标最接近，击杀和无采样留空', () => {
  const early = pull({ 1: [[1, 1], [3, 0.62], [60, 0.62], [61, 0.48]] })
  const healed = pull({ 1: [[1, 1], [50, 0.07], [52, 0.07], [90, 1]] })
  const kill = pull({ 1: [[1, 1], [2, 0]] }, { result: 'kill' })
  const blind = pull({ 1: [] })
  const all = [early, healed, kill, blind]
  assert.equal(words(early, all), '最低 48.0%')
  assert.equal(words(healed, all), '最接近 7.0%')
  assert.equal(words(healed, all, true), 'Closest 7.0%')
  assert.equal(note(healed, all), '首领最低 7.0%（00:50）')
  assert.equal(note(healed, all, true), 'Lowest boss health 7.0% (00:50)')
  assert.equal(words(kill, all), undefined)
  assert.equal(words(blind, all), undefined)
  // One attempt alone has nothing to be closer than.
  assert.equal(words(healed, [healed, kill]), '最低 7.0%')
  // A sliver is not zero, and two pulls that are level leave the mark out.
  const sliver = pull({ 1: [[1, 1], [2, 0.004]] })
  sliver.actors[1].samples[1].max = 100000
  sliver.actors[1].samples[1].hp = 40
  assert.equal(words(sliver, [sliver]), '最低 0.1%')
  const twin = { ...early, id: 'twin' }
  assert.equal(words(early, [early, twin]), '最低 48.0%')
})

test('多个首领写还剩几个，倒在 1 点血的算倒下，没遇到的照样计数', () => {
  const both = pull({ 1: [[1, 1], [2, 0.4]], 2: [[1, 1], [2, 0.5]] })
  const first = pull({ 1: [[1, 1], [2, 0.9]] })
  const last = pull({ 1: [[1, 1], [2, 0.001]], 2: [[1, 1], [2, 0.001]], 3: [[1, 1], [2, 0.18]] })
  const all = [both, first, last]
  assert.equal(words(both, all), '剩 3/3')
  assert.equal(words(first, all), '剩 3/3')
  assert.equal(words(last, all), '最接近 剩 1/3')
  assert.equal(words(last, all, true), 'Closest 1/3 left')
  assert.equal(note(last, all), '首领1 已倒下，首领2 已倒下，首领3 18.0%')
  // The raid never hits an ally it has to heal, so it is not one of the bosses.
  const healed = pull({ 1: [[1, 1], [2, 0.3]], 2: [[1, 0.2], [2, 0.6]] }, {}, [2])
  assert.equal(words(healed, [healed]), '最低 30.0%')
})

test('共用血量的首领按一条血算，取最低的一次', () => {
  const duo = { encounter: 3485, name: '萨亚德的折磨' }
  const far = pull({ 259905: [[1, 1], [2, 0.6]], 259906: [[1, 1], [2, 0.6]] }, duo)
  const near = pull({ 259905: [[1, 1], [2, 0.021]], 259906: [[1, 1], [3, 0.02]] }, duo)
  const lone = pull({ 259906: [[1, 1], [2, 0.9]] }, duo)
  const all = [far, near, lone]
  assert.equal(words(far, all), '最低 60.0%')
  assert.equal(words(near, all), '最接近 2.0%')
  assert.equal(note(near, all), '首领最低 2.0%（00:03）')
  assert.equal(words(lone, all), '最低 90.0%')
})

test('加拉里斯倒下会满血再起，之后按卡斯里斯的血量算', () => {
  const round = (...body: Health[]) => ({ 250075: [[1, 1], ...body] as Health[] })
  const possessed = (bars: Record<number, Health[]>, change: Partial<Fight> = {}) => {
    const f = pull(bars, { encounter: 3345, name: '深渊者加拉里斯', ...change })
    for (const a of f.actors)
      if (a.id.includes('-254472-')) Object.assign(a, { kind: 'enemy', name: '卡斯里斯' })
    return f
  }
  const full: Health[] = [[1, 1], [2, 1]]
  const early = possessed({ ...round([62, 0.287], [63, 0.287]), 254472: full })
  const fallen = possessed({ ...round([62, 0], [63, 0]), 254472: full })
  const first = { ...round([87, 0], [88, 0], [125, 0.9]), 254472: [[90, 1], [94, 0.8]] as Health[] }
  const once = possessed(first, { duration: 130 })
  const far = possessed({ ...first, 254472: [...first[254472], [340, 0.54], [343, 0.52]] }, { duration: 350 })
  const kill = possessed(first, { result: 'kill' })
  const all = [early, fallen, once, far, kill]
  assert.equal(words(early, all), '最低 28.7%')
  assert.equal(words(fallen, all), '卡斯里斯 100.0%')
  assert.equal(words(once, all), '卡斯里斯 80.0%')
  assert.equal(words(far, all), '最接近 卡斯里斯 52.0%')
  assert.equal(note(far, all), '卡斯里斯最低 52.0%（05:43）')
  // Without a second bar in any pull his own health decides.
  const later = possessed(round([70, 0.2], [71, 0.2]))
  assert.equal(words(later, [early, later]), '最接近 20.0%')
  // The end of the log is missing, but he stayed down.
  const cut = possessed(first, { result: 'partial' })
  cut.events = [...cut.events, { ...swing, t: 100, kind: 'death', dst: cut.actors[1].id }]
  cut.actors[1].samples = cut.actors[1].samples.filter((s) => s.t < 100)
  assert.equal(words(cut, [cut]), undefined)
})

test('未结束的场次里首领已阵亡时不写血量', () => {
  const samples: Record<number, Health[]> = { 1: [[1, 1], [2, 0.2]] }
  const cut = pull(samples, { result: 'partial' })
  assert.equal(words(cut, [cut]), '最低 20.0%')
  const dead = pull(samples, { result: 'partial' })
  dead.events = [...dead.events, { ...swing, t: 3, kind: 'death', dst: dead.actors[1].id }]
  assert.equal(words(dead, [dead]), undefined)
})

test('提示写出最低血量时所处的阶段名，推测的阶段不写', () => {
  const samples: Record<number, Health[]> = { 250077: [[1, 0.4], [20, 0.09], [21, 0.09]] }
  const known = pull(samples, { encounter: 3346, name: '鬼影缠身的卡斯里斯' })
  assert.equal(note(known, [known]), '首领最低 9.0%（00:20，10% 最后一轮）')
  assert.equal(note(known, [known], true), 'Lowest boss health 9.0% (00:20, Final round at 10%)')
  const guessed = pull({ 250074: [[1, 1], [60, 0.5], [61, 0.5]] }, { encounter: 3343, name: '追踪者静风' })
  assert.equal(note(guessed, [guessed]), '首领最低 50.0%（01:00）')
})

const quick = (f: Fight, all: Fight[]) => briefData(f, all, false, false, true, false)

test('战后速览在未击杀旁写首领剩下的血量，没有采样时不写', () => {
  const reach = (f: Fight) => quick(f, [f]).reach
  assert.deepEqual(reach(base), { who: '', value: '14.6%' })
  assert.equal(reach({ ...base, result: 'kill' }), undefined)
  assert.equal(reach({ ...base, actors: base.actors.map((a) => ({ ...a, samples: [] })) }), undefined)
  // Of several bosses it counts those that are left.
  const council = pull({ 1: [[1, 1], [2, 0.3]], 2: [[1, 1], [2, 0]], 3: [[1, 1], [2, 0.8]] })
  assert.deepEqual(reach(council), { who: '', value: '2/3' })
})

test('战后速览写同一晚上一次尝试剩下的血量，隔了一晚、击杀或没有采样时不写', () => {
  const at = (started: string, share: number, change: Partial<Fight> = {}) =>
    pull({ 1: [[1, 1], [2, share]] }, { started, ...change })
  const last = at('2026-01-02T20:00:00.000', 0.61)
  const now = at('2026-01-02T20:10:00.000', 0.382)
  const before = (f: Fight, ...all: Fight[]) => quick(f, [f, ...all]).before?.value
  assert.equal(before(now, last), '61.0%')
  assert.equal(before(last, now), undefined)
  assert.equal(before({ ...now, result: 'kill' }, last), undefined)
  assert.equal(before({ ...now, actors: now.actors.map((a) => ({ ...a, samples: [] })) }, last), undefined)
  // A pull that was reset at once is no attempt to compare with.
  const reset = at('2026-01-02T20:05:00.000', 0.99, { duration: 4, events: [{ ...swing, t: 1, amount: 0 }] })
  assert.equal(before(now, reset, last), '61.0%')
  // Four hours without a fight end the evening, trash in between keeps it going.
  const late = at('2026-01-03T00:30:00.000', 0.2)
  const trash = at('2026-01-02T22:00:00.000', 0.5, { result: 'pack', name: '小怪' })
  assert.equal(before(late, last), undefined)
  assert.equal(before(late, trash, last), '61.0%')
})
