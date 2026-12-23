import test from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
const require = createRequire(import.meta.url)
const { newerVersion } = require('../desktop/release.cjs')
const pkg = require('../package.json')

test('已装插件写着更新的桌面端版本时才提示，读不出来就不提示', (t) => {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'lens-release-'))
  t.after(() => fs.rmSync(folder, { recursive: true, force: true }))
  const toc = path.join(folder, 'ForeverLens.toc')
  const named = (line: string, running = '1.9.3') => {
    fs.writeFileSync(toc, '## Interface: 16001\r\n## Version: 9.0.0\r\n' + line + '\r\nCore.lua\r\n')
    return newerVersion(folder, running)
  }
  const field = '## X-ForeverLens-Desktop: '
  for (const version of ['1.9.4', '1.10.0', '2.0.0']) assert.equal(named(field + version), version)
  for (const version of ['1.9.3', '1.8.12', '0.20.30']) assert.equal(named(field + version), '')
  for (const line of ['', field, field + '2.0', field + '2.0.0-beta', '# ' + field + '2.0.0', '## Desktop: 2.0.0'])
    assert.equal(named(line), '', line)
  fs.writeFileSync(toc, field + '2.0.0\n' + '#'.repeat(65536))
  assert.equal(newerVersion(folder, '1.9.3'), '')
  const elsewhere = path.join(folder, 'other.toc')
  fs.writeFileSync(elsewhere, field + '2.0.0\n')
  fs.rmSync(toc)
  assert.throws(() => newerVersion(folder, '1.9.3'))
  // Windows links to a file only for administrators and in developer mode.
  try {
    fs.symlinkSync(elsewhere, toc)
  } catch (e) {
    if (process.platform !== 'win32') throw e
    return
  }
  assert.equal(newerVersion(folder, '1.9.3'), '')
})

test('随附插件写明桌面端版本，且不比当前版本新', () => {
  assert.match(newerVersion('addon/ForeverLens', '0.0.0'), /^\d+\.\d+\.\d+$/)
  assert.equal(newerVersion('addon/ForeverLens', pkg.version), '')
})
