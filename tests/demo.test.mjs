import test from 'node:test'
import assert from 'node:assert/strict'
import { gunzipSync } from 'node:zlib'
import { exampleBattle, packedBattle } from '../demo.mjs'

test('内置演示打包后不带时间和操作系统标记，各系统构建的页面相同', () => {
  const packed = Buffer.from(packedBattle(), 'base64')
  // https://www.rfc-editor.org/rfc/rfc1952#section-2.3
  assert.equal(packed.toString('hex', 0, 10), '1f8b08000000000000ff')
  assert.equal(gunzipSync(packed).toString(), exampleBattle())
})
