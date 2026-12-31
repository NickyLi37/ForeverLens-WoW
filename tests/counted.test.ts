import { beforeEach, test } from 'node:test'
import assert from 'node:assert/strict'
import {
  changeSides, forgetChoices, isCounted, outcomeName, readChoices, resetKey, withChoice,
} from '../src/counted.ts'
import type { Fight } from '../src/model.ts'
import { nameless } from '../src/nameless.ts'
import { nights } from '../src/night.ts'
import { parseLog } from '../src/parser.ts'
import { resetLog } from './fixture.ts'

const key = 'foreverlens.countedPulls'
const kept = new Map<string, string>()
Object.defineProperty(globalThis, 'localStorage', {
  configurable: true,
  value: {
    getItem: (name: string) => kept.get(name) ?? null,
    setItem: (name: string, value: string) => kept.set(name, value),
    removeItem: (name: string) => kept.delete(name),
  },
})
beforeEach(() => kept.clear())

const book = { file: 'a.txt', ...parseLog(resetLog(), 'a.txt') }
const [reset, kill] = book.fights
const pulls = (fights: Fight[], choices = readChoices()) => nights([{ file: 'a.txt', fights }], choices)[0].pulls.length

test('恢复计入记在本机，撤销后不留痕迹，旧格式照样能读', () => {
  assert.equal(pulls([reset, kill]), 1)
  const counted = changeSides(reset, readChoices())
  assert.equal(pulls([reset, kill], counted), 2)
  assert.deepEqual([...readChoices()], [[resetKey(reset), true]])
  changeSides(reset, readChoices())
  assert.equal(kept.get(key), '{}')

  kept.set(key, JSON.stringify([resetKey(reset)]))
  assert.equal(isCounted(reset, readChoices()), true)
  kept.set(key, 'broken')
  assert.equal(readChoices().size, 0)
})

test('另存的战报带着恢复计入的结果，去掉姓名也一样，打开的人可以改回去', () => {
  const choices = changeSides(reset, readChoices())
  const plain = nameless([book])
  const written = [
    book.fights.map((f) => withChoice(f, f, choices)),
    book.fights.map((f) => withChoice(f, plain.fight(f), choices)),
  ].map((fights) => JSON.parse(JSON.stringify(fights)) as Fight[])
  // Another computer has no choice of its own.
  kept.clear()
  for (const fights of written) {
    assert.deepEqual(fights.map((f) => f.counted), [true, undefined])
    assert.equal(pulls(fights), 2)
    const back = changeSides(fights[0], readChoices())
    assert.equal(pulls(fights, back), 1)
    assert.equal(withChoice(fights[0], fights[0], back).counted, undefined)
    // Counting it again is what the report says anyway, so nothing stays behind.
    changeSides(fights[0], back)
    assert.equal(kept.get(key), '{}')
  }
})

test('列表里疑似重置有自己的名字，恢复计入后写未击杀', () => {
  assert.deepEqual([outcomeName(reset), outcomeName(kill)], ['疑似重置', '击杀'])
  changeSides(reset, readChoices())
  assert.equal(outcomeName(reset), '未击杀')
})

test('清空本机存档时一并清掉恢复计入的记录', () => {
  changeSides(reset, readChoices())
  assert.ok(kept.has(key))
  forgetChoices()
  assert.equal(kept.size, 0)
})
