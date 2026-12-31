import test from 'node:test'
import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import { clock } from '../src/analysis.ts'
import { timeScale } from '../src/scale.ts'

const written = (duration: number, room: number) => timeScale(duration, room).map((t) => clock(t))

test('时间刻度取整，末端写真实用时', () => {
  // A third of this fight is 01:42.
  assert.deepEqual(written(306, 6), ['00:00', '01:00', '02:00', '03:00', '04:00', '05:06'])
  assert.deepEqual(written(306, 4), ['00:00', '02:00', '05:06'])
  assert.deepEqual(written(96.4, 6), ['00:00', '00:20', '00:40', '01:00', '01:20', '01:36'])
  assert.deepEqual(written(7.2, 6), ['00:00', '00:02', '00:04', '00:06', '00:07'])
  assert.deepEqual(written(5400, 6), ['00:00', '15:00', '30:00', '45:00', '60:00', '75:00', '90:00'])
})

test('刻度放不下就少写，最后一格不压到末端', () => {
  for (const duration of [0.4, 3, 12.5, 59.9, 60, 61, 124, 306, 333, 599, 601, 1800, 4000])
    for (const room of [0, 0.5, 1, 2, 3.4, 5, 8, 11, 30]) {
      const times = timeScale(duration, room)
      assert.equal(times[0], 0)
      assert.equal(times.at(-1), duration)
      const least = duration / Math.max(room, 1e-9)
      for (let i = 1; i < times.length - 1; i++) {
        const step = times[i] - times[i - 1]
        assert.equal(step, times[1])
        assert.ok(step >= least * 0.999, `${duration} s, ${room} labels: ${times}`)
      }
      if (times.length > 2) assert.ok(duration - times.at(-2)! >= least * 0.899, `${duration} s: ${times}`)
    }
})

test('时间刻度只在 scale.ts 里算', () => {
  // The rulers of the map count yards, those of an evening count minutes.
  const others = new Set(['scale.ts', 'scene.ts', 'nightLane.ts'])
  const own = readdirSync(new URL('../src', import.meta.url))
    .filter((name) => /\.tsx?$/.test(name) && !others.has(name))
    .filter((name) => /\[1, 2, (?:3, )?5, 10/.test(readFileSync(new URL('../src/' + name, import.meta.url), 'utf8')))
  assert.deepEqual(own, [])
})
