import assert from 'node:assert/strict'
import test from 'node:test'
import { gzipSync } from 'node:zlib'
import { exampleBattle } from '../demo.mjs'
import { pack, unpack } from '../src/pack.ts'
import { parseLog } from '../src/parser.ts'

async function read(blob: Blob) {
  const rows = []
  for await (const row of unpack(blob.stream())) rows.push(row)
  return rows
}
test('an archive is written and read one fight at a time', async (t) => {
  const { fights } = parseLog(exampleBattle(), 'pack.txt')
  const lengths: number[] = []
  const { stringify } = JSON
  t.mock.method(JSON, 'stringify', (value: unknown) => {
    const text = stringify(value)
    lengths.push(text.length)
    return text
  })
  const packed = await new Response(pack(fights)).blob()
  // A string for all of them would stop at V8's limit after about 840 MB of logs.
  assert.ok(Math.max(...lengths) < lengths.reduce((a, b) => a + b) / 4)
  assert.deepEqual(await read(packed), JSON.parse(stringify(fights)))
})
test('an archive of 1.0.1 is a single value, a cut one is refused', async () => {
  const old = { schema: 1, books: [{ file: '换行\n.txt', fights: [] }] }
  const packed = gzipSync(JSON.stringify(old))
  assert.deepEqual(await read(new Blob([packed])), [old])
  await assert.rejects(read(new Blob([packed.subarray(0, 40)])))
  await assert.rejects(read(new Blob([gzipSync('{"schema":')])))
})
