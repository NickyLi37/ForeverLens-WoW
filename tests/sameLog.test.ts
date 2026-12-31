import assert from 'node:assert/strict'
import test from 'node:test'
import { exampleBattle } from '../demo.mjs'
import { parseLog } from '../src/parser.ts'
import { assignImports, same } from '../src/sameLog.ts'
import { foldPulls } from '../src/attempts.ts'
import { resultsOf } from '../src/results.ts'
import { withoutNames } from '../src/nameless.ts'
import { loneLog, raidLog, volleyLog } from './fixture.ts'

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

const read = (text: string, file = '团本.txt') => ({ ...parseLog(text, file), file, read: text.length })
test('同名日志按内容分开，同批、分批、反序或重新打开都有各自的文件和战斗编号', () => {
  const a = read(loneLog()), b = read(volleyLog())
  for (const pair of [[a, b], [b, a]]) {
    const batch = assignImports([], pair)
    assert.deepEqual(batch.map((x) => x.file), ['团本.txt', '团本 (2).txt'])
    assert.equal(foldPulls(batch).fights.length, 2)
    assert.deepEqual(batch, [pair[0], ...assignImports([pair[0]], [pair[1]])])
    for (const book of batch)
      for (const f of book.fights) assert.ok(f.file === book.file && f.id.startsWith(book.file + '|'))
    const again = assignImports(batch, [...pair].reverse())
    assert.equal(again[0].fights, batch[1].fights)
    assert.equal(again[1].fights, batch[0].fights)
    const kept = batch.map(({ file, source, fights }) => ({ file, source, pulls: resultsOf(fights) }))
    assert.deepEqual(assignImports([], pair, kept), batch)
    assert.ok(!JSON.stringify(withoutNames(batch)).includes('团本.txt'))
  }
  assert.equal(assignImports([], [a, read(loneLog())]).length, 1)
  const natural = read(raidLog(), '团本 (2).txt')
  assert.deepEqual(assignImports([], [a, b, natural]).map((x) => x.file), ['团本.txt', '团本 (3).txt', natural.file])
  assert.equal(assignImports([], [a], [{ file: a.file }])[0].file, '团本 (2).txt')
})

test('同名、同一时间、同一首领的不同副本分开，追加只更新有同一开头的那份', () => {
  const text = raidLog()
  const a = read(text.replaceAll('-10001-', '-10002-'))
  const short = read(text.slice(0, text.indexOf('ENCOUNTER_START', text.indexOf('ENCOUNTER_END'))).trimEnd())
  const before = assignImports([], [a, short])
  assert.equal(before[1].fights.length, 1)
  const [grown] = assignImports(before, [read(text)])
  assert.equal(grown.file, '团本 (2).txt')
  assert.equal(grown.fights.length, 2)
  assert.equal(foldPulls([a, grown]).fights.length, 4)
  assert.equal(assignImports([a, grown], [short])[0], grown)
  assert.equal(assignImports([], [short, read(text)]).length, 1)
  const full = read(text)
  const folder = new Map([[full.file, full.read]])
  assert.equal(assignImports([full], [short], [], folder)[0], short)
  assert.equal(assignImports([full], [short])[0], full)
  assert.deepEqual(assignImports([], [full, short], [], folder), [full])
  const changed = structuredClone(full)
  changed.fights[0].result = changed.fights[0].result === 'kill' ? 'wipe' : 'kill'
  assert.equal(assignImports([], [full, changed]).length, 2)
})

test('只保留进度后重读同名视角，推定结果不能覆盖原本明确的击杀', () => {
  const book = read(loneLog())
  book.fights[0].result = 'kill'
  const prior = resultsOf(book.fights)
  assert.equal(prior.length, 1)
  assert.equal(prior[0].inferred, undefined)
  const kept = [{ file: book.file, pulls: prior }]
  const weaker = structuredClone(book)
  weaker.fights[0].inferred = true
  assert.equal(assignImports([], [weaker], kept)[0].file, '团本 (2).txt')
  assert.equal(assignImports([], [book], kept)[0].file, '团本.txt')
})
