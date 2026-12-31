import test from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { isSigned, sameProgram, signing, unsignedLibraries } from '../scripts/signing.mjs'
import { runtimeFolder } from '../scripts/verify-package.mjs'
const require = createRequire(import.meta.url)

/** A made-up program of 64 or 32 bits that does nothing. */
function program({ wide = true, length = 1003, fill = 7 } = {}) {
  const pe = Buffer.alloc(length, fill)
  pe.fill(0, 0, 512)
  pe.write('MZ')
  pe.writeUInt32LE(128, 0x3c)
  pe.write('PE\0\0', 128)
  pe.writeUInt16LE(wide ? 0x20b : 0x10b, 152)
  return pe
}
/** Signs it the way signtool does: zeros up to a multiple of eight, the signature, its place, a checksum. */
function signed(pe, size = 64, wide = true) {
  const start = Math.ceil(pe.length / 8) * 8
  const out = Buffer.concat([pe, Buffer.alloc(start - pe.length), Buffer.alloc(size, 0x30)])
  out.writeUInt32LE(0xbeef, 152 + 64)
  const entry = 152 + (wide ? 112 : 96) + 32
  out.writeUInt32LE(start, entry)
  out.writeUInt32LE(size, entry + 4)
  return out
}

test('不设变量就不签名，打包配置和以前一样', () => {
  assert.deepEqual(signing({}, 'no such folder'), {})
  assert.deepEqual(signing({ WIN_CSC_LINK: '', PATH: 'x' }, 'no such folder'), {})
  // The build of a tag has no certificate and must stay as it is.
  for (const file of ['provenance.yml', 'check.yml'])
    assert.doesNotMatch(readFileSync('.github/workflows/' + file, 'utf8'), /FL_SIGN|CSC_LINK/)
})

/** A folder like the one of Electron: a library of its own, one from Microsoft, and something else. */
function runtime(t) {
  const dir = mkdtempSync(join(tmpdir(), 'foreverlens-signing-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  writeFileSync(join(dir, 'ffmpeg.dll'), program())
  writeFileSync(join(dir, 'd3dcompiler_47.dll'), signed(program()))
  writeFileSync(join(dir, 'icudtl.dat'), 'x')
  return dir
}

test('证书只从环境变量来，签不上就不出安装包', (t) => {
  const dir = runtime(t)
  const thumbprint = '0123456789abcdef0123456789abcdef01234567'
  const wanted = {
    forceCodeSigning: true,
    signExts: ['.exe', 'ffmpeg.dll'],
    signtoolOptions: { signingHashAlgorithms: ['sha256'], certificateSha1: thumbprint.toUpperCase() },
  }
  assert.deepEqual(signing({ FL_SIGN_THUMBPRINT: thumbprint }, dir), wanted)
  // The certificate dialog of Windows puts an invisible mark in front and spaces between.
  assert.deepEqual(signing({ FL_SIGN_THUMBPRINT: '\u200e' + thumbprint.match(/../g).join(' ') }, dir), wanted)
  for (const wrong of ['', ' ', 'abc', thumbprint + '0', 'x' + thumbprint.slice(1)])
    assert.throws(() => signing({ FL_SIGN_THUMBPRINT: wrong }), /40 digits/)
  const file = signing({ WIN_CSC_LINK: 'test.pfx', WIN_CSC_KEY_PASSWORD: 'x' })
  assert.deepEqual(file.signtoolOptions, { signingHashAlgorithms: ['sha256'] })
  assert.equal(file.forceCodeSigning, true)
  assert.throws(() => signing({ WIN_CSC_LINK: 'test.pfx', FL_SIGN_THUMBPRINT: thumbprint }), /one certificate/)
})

test('打包工具认得这些设置，每个文件只用 SHA-256 签一次并带时间戳', async (t) => {
  const { validateConfiguration } = require('app-builder-lib/out/util/config/config.js')
  const { DebugLogger } = require('builder-util')
  const { WindowsSignToolManager } = require('app-builder-lib/out/codeSign/windowsSignToolManager.js')
  const thumbprint = 'A'.repeat(40)
  const win = signing({ FL_SIGN_THUMBPRINT: thumbprint }, runtime(t))
  await validateConfiguration({ win }, new DebugLogger(false))
  await assert.rejects(validateConfiguration({ win: { ...win, signExtensions: [] } }, new DebugLogger(false)))
  const calls = []
  const manager = new WindowsSignToolManager({
    platformSpecificBuildOptions: win,
    config: {},
    appInfo: { productName: 'ForeverLens', type: undefined, computePackageUrl: async () => null },
    info: { getWorkspaceRoot: async () => '.' },
    vm: { value: Promise.resolve({
      toVmFile: (x) => x,
      powershellCommand: { value: Promise.resolve('powershell') },
      exec: async () => JSON.stringify({ Subject: 'CN=Test', Thumbprint: thumbprint, PSParentPath: 'Microsoft.PowerShell.Security\\Certificate::CurrentUser\\My' }),
    }) },
  })
  manager.doSign = async (options) => void calls.push(options.computeSignToolArgs(true))
  assert.equal(await manager.signFile({ path: 'ForeverLens.exe', options: win }), true)
  assert.equal(calls.length, 1)
  const line = calls[0].join(' ')
  assert.match(line, /^sign \/tr http\S+ \/sha1 A{40} \/s My /)
  assert.match(line, /\/fd sha256 \/td sha256/)
})

test('签过名的文件还是原来的程序，改一个字节或在签名后面塞东西就不是', () => {
  for (const wide of [true, false]) {
    const plain = program({ wide })
    const shipped = signed(plain, 64, wide)
    assert.deepEqual([isSigned(plain), isSigned(shipped)], [false, true])
    assert.ok(sameProgram(plain, plain))
    assert.ok(sameProgram(plain, shipped))
    // One that Microsoft had signed before gets another signature in its place.
    assert.ok(sameProgram(signed(plain, 40, wide), shipped))
    for (const at of [200, 600, 1002]) {
      const changed = Buffer.from(shipped)
      changed[at] ^= 1
      assert.equal(sameProgram(plain, changed), false, 'Byte ' + at)
    }
    assert.equal(sameProgram(plain, Buffer.concat([shipped, Buffer.from('more')])), false)
    assert.equal(sameProgram(plain, signed(Buffer.concat([plain, Buffer.alloc(9)]), 64, wide)), false)
    assert.equal(sameProgram(shipped, plain), false)
  }
  assert.throws(() => sameProgram(Buffer.alloc(600), Buffer.alloc(600)), /Not a Windows program/)
})

test('没有签名的 DLL 一起签，微软签过的不动', (t) => {
  assert.deepEqual(unsignedLibraries(runtime(t)), ['ffmpeg.dll'])
  // The real ones, where they have been fetched for a build.
  const real = runtimeFolder('windows')
  if (existsSync(join(real, 'electron.exe'))) {
    const libraries = unsignedLibraries(real)
    assert.ok(libraries.includes('ffmpeg.dll'), libraries.join())
    assert.ok(!libraries.includes('d3dcompiler_47.dll'), libraries.join())
  }
})
