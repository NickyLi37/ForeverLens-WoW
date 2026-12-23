import assert from 'node:assert/strict'
import test from 'node:test'
import { exampleBattle } from '../demo.mjs'
import { parseLog } from '../src/parser.ts'
import { same } from '../src/sameLog.ts'

test('a stored log equals the log read again, until one value differs', () => {
  const read = () => parseLog(exampleBattle(), 'same.txt').fights
  const stored = JSON.parse(JSON.stringify(read()))
  assert.ok(same(read(), stored))
  assert.ok(same(stored, read()))
  assert.ok(same({ a: 1, b: undefined }, { a: 1 }))
  const { events, actors } = stored.at(-1)
  events.at(-1).t += 0.001
  assert.ok(!same(read(), stored))
  events.at(-1).t = read().at(-1)!.events.at(-1)!.t
  assert.ok(same(read(), stored))
  // A newer version reads more from the same lines.
  actors[0].more = 1
  assert.ok(!same(read(), stored))
  assert.ok(!same(stored, read()))
  assert.ok(!same(stored, stored.slice(1)))
})
