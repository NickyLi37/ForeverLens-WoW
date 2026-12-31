// The Ed25519 key of the publisher signs the update list and the guide data. It lives only on the
// Windows release machine, protected by DPAPI for that account. Nothing here prints private material.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { createPrivateKey, createPublicKey } from 'node:crypto'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const folder = () => {
  assert.equal(process.platform, 'win32', 'Sign on the Windows release machine')
  return join(process.env.LOCALAPPDATA, 'ForeverLens-Release')
}
const file = () => join(folder(), 'windows-x64.dpapi')

function dpapi(input, method) {
  const shell = join(process.env.SystemRoot, 'System32/WindowsPowerShell/v1.0/powershell.exe')
  const script = [
    "$ErrorActionPreference = 'Stop'",
    'Add-Type -AssemblyName System.Security',
    '$v = [Convert]::FromBase64String([Console]::In.ReadToEnd())',
    '$p = [Security.Cryptography.ProtectedData]::' + method + "($v, $null, 'CurrentUser')",
    '[Console]::Write([Convert]::ToBase64String($p))',
  ].join('\n')
  const result = execFileSync(shell, ['-NoProfile', '-NonInteractive', '-Command', script], {
    input: input.toString('base64'), windowsHide: true, encoding: 'ascii',
  })
  return Buffer.from(result, 'base64')
}
export function loadKey() {
  return createPrivateKey({
    key: dpapi(readFileSync(file()), 'Unprotect'), type: 'pkcs8', format: 'der',
  })
}
/** The public half, as desktop/update-manifest.cjs has it. */
export function encoded(key) {
  return createPublicKey(key).export({ type: 'spki', format: 'der' }).toString('base64')
}
export function saveKey(privateKey) {
  const wrapped = dpapi(privateKey.export({ type: 'pkcs8', format: 'der' }), 'Protect')
  mkdirSync(folder(), { recursive: true })
  writeFileSync(file(), wrapped, { flag: 'wx' })
  assert.equal(encoded(loadKey()), encoded(privateKey))
}
