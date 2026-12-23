import assert from 'node:assert/strict'
import test from 'node:test'

test('a page without IndexedDB starts: the archive is only touched when it is used', async () => {
  assert.equal(typeof IDBKeyRange, 'undefined')
  await import('../src/vault.ts')
})
