import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { runtimeFolder, verifyWindowsRuntime } from '../scripts/verify-package.mjs'

// Only synthetic file headers. No native program or Windows installation needed.
function header(machine = 0x8664) {
  const pe = Buffer.alloc(512)
  pe.write('MZ')
  pe.writeUInt32LE(128, 0x3c)
  pe.write('PE\0\0', 128)
  pe.writeUInt16LE(machine, 132)
  pe.writeUInt16LE(240, 148)
  pe.writeUInt16LE(0x20b, 152)
  return pe
}

function fixture(t) {
  const dir = mkdtempSync(join(tmpdir(), 'foreverlens-package-'))
  t.after(() => rmSync(dir, { recursive: true, force: true, maxRetries: 4 }))
  const electron = join(dir, 'electron')
  const root = join(dir, 'win-unpacked')
  const lock = { packages: { 'node_modules/electron': { version: '45.8.2' } } }
  for (const folder of [electron, root]) {
    mkdirSync(folder)
    writeFileSync(join(folder, 'version'), '45.8.2\r\n')
  }
  const source = join(electron, 'electron.exe')
  const target = join(root, 'ForeverLens.exe')
  writeFileSync(source, header())
  writeFileSync(target, header())
  const check = (input = lock) => verifyWindowsRuntime(electron, root, input)
  return { source, target, electron, root, check }
}

test('Windows 校验核对锁文件、源发行包和成品的 Electron 版本', (t) => {
  const { check, electron, root } = fixture(t)
  assert.equal(check(), '45.8.2')
  assert.throws(() => check({ packages: {} }), /Missing locked Electron version/)
  writeFileSync(join(electron, 'version'), 'v45.8.1')
  assert.throws(() => check(), /version differs from package-lock/)
  writeFileSync(join(root, 'version'), '45.8.1')
  assert.throws(() => check(), /version differs from package-lock/)
  writeFileSync(join(electron, 'version'), '45.8.2')
  assert.throws(() => check(), /version differs from package-lock/)
})

test('Windows x64 包拒绝 ARM64 运行库和 32 位成品', (t) => {
  const { check, source, target } = fixture(t)
  writeFileSync(source, header(0xaa64))
  assert.throws(() => check(), /AMD64/)
  writeFileSync(source, header())
  writeFileSync(target, header(0x14c))
  assert.throws(() => check(), /AMD64/)
  const pe32 = header()
  pe32.writeUInt16LE(0x10b, 152)
  writeFileSync(target, pe32)
  assert.throws(() => check(), /PE32\+/)
})

test('Windows 成品需要完整的 MZ、PE 签名和可选头', (t) => {
  const { check, target } = fixture(t)
  for (const data of [
    Buffer.alloc(512),
    header().subarray(0, 40),
    header().subarray(0, 150),
    header().subarray(0, 160),
    header().fill(0, 128, 132),
  ]) {
    writeFileSync(target, data)
    assert.throws(() => check(), /Invalid or truncated PE header/)
  }
})

test('两个系统的运行库各放各的目录，互不覆盖', () => {
  const installed = 'node_modules/electron/dist'
  assert.equal(runtimeFolder('mac', 'darwin', {}), installed)
  assert.equal(runtimeFolder('windows', 'win32', {}), installed)
  // A Windows package made on a Mac never reads the Mac's own runtime.
  assert.equal(runtimeFolder('windows', 'darwin', {}), '.cache/electron/win32-x64')
  assert.equal(runtimeFolder('windows', 'darwin', { FL_ELECTRON_WIN: 'D:\\runtime' }), 'D:\\runtime')
  assert.equal(runtimeFolder('mac', 'darwin', { FL_ELECTRON_WIN: 'D:\\runtime' }), installed)
})
