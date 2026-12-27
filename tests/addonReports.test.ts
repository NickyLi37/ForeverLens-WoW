import assert from 'node:assert/strict'
import test from 'node:test'
import { readFileSync } from 'node:fs'
import { deathNotes } from '../src/reviewRules.ts'

const file = (name: string) => readFileSync('addon/ForeverLens/' + name, 'utf8')

test('同一次阵亡，插件和桌面端给的是同一句判读', () => {
  const block = file('Review.lua').match(/^local notes = \{\n([\s\S]*?)^\}/m)?.[1] ?? ''
  const notes = Object.fromEntries(
    [...block.matchAll(/\[(\d+)\] = \{(\d+), T\("([^"]+)",\s*"([^"]+)"\)\}/g)].map(([, id, fight, zh, en]) => [
      id,
      { fight: Number(fight), text: [zh, en] },
    ]),
  )
  assert.deepEqual(notes, { ...deathNotes })
})

type Colour = [number, number, number]
const colours = (name: string) =>
  Object.fromEntries(
    [...(file('Theme.lua').match(new RegExp('^    ' + name + ' = \\{(.*)\\},$', 'm'))?.[1] ?? '').matchAll(/(\w+)="([0-9a-f]{6})"/g)].map(
      ([, key, hex]) => [key, [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255) as Colour],
    ),
  )
const linear = (colour: Colour) => colour.map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)) as Colour
const light = (colour: Colour) => linear(colour).reduce((sum, v, i) => sum + v * [0.2126, 0.7152, 0.0722][i], 0)
function contrast(a: Colour, b: Colour) {
  const [low, high] = [light(a), light(b)].sort((x, y) => x - y)
  return (high + 0.05) / (low + 0.05)
}
/** CIE L*a*b*: the distance of two colours in it is about as large as the difference that is seen. */
function lab(colour: Colour): Colour {
  const [r, g, b] = linear(colour)
  const [x, y, z] = [
    (0.4124 * r + 0.3576 * g + 0.1805 * b) / 0.9505,
    0.2126 * r + 0.7152 * g + 0.0722 * b,
    (0.0193 * r + 0.1192 * g + 0.9505 * b) / 1.089,
  ].map((t) => (t > 216 / 24389 ? Math.cbrt(t) : (841 / 108) * t + 4 / 29))
  return [116 * y - 16, 500 * (x - y), 200 * (y - z)]
}

test('浅色主题里九个职业的条和名字都分得开，也都看得清', () => {
  const grounds = colours('light')
  for (const [name, least, apart] of [
    ['barLight', 3, 25],
    ['classLight', 4.5, 20],
  ] as const) {
    const set = Object.entries(colours(name))
    assert.equal(set.length, 9, name)
    for (const [i, [one, a]] of set.entries()) {
      for (const ground of ['panel', 'ground']) {
        const seen = contrast(a, grounds[ground])
        assert.ok(seen >= least, name + ' ' + one + ' on ' + ground + ': ' + seen.toFixed(2))
      }
      for (const [other, b] of set.slice(i + 1)) {
        const far = Math.hypot(...lab(a).map((v, n) => v - lab(b)[n]))
        assert.ok(far >= apart, name + ' ' + one + ' / ' + other + ': ' + far.toFixed(1))
      }
    }
  }
})
