// Run only on the release machine, after reviewing the final Windows artifact.
// No private material in the checkout, arguments, build environment or CI.
import { createPrivateKey, createPublicKey, generateKeyPairSync } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import { readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import assert from 'node:assert/strict'
import pkg from '../package.json' with { type: 'json' }
import { encoded, loadKey, saveKey } from './release-key.mjs'
import { prepareFeed, verifyFeed } from './update-feed.mjs'

const [command, ...extra] = process.argv.slice(2)
const check = command === '--verify'
if (!check) assert.equal(process.platform, 'win32', 'Sign updates on the Windows release machine')
const portable = command === '--backup' || command === '--restore'
const keyOnly = command === '--init' || command === '--public-key'

if (portable || keyOnly)
  assert.equal(extra.length, Number(portable), 'Only backup and restore take a file argument')
if (portable) {
  assert.ok(!process.stdin.isTTY, 'Pipe the backup passphrase from a masked prompt')
  const passphrase = readFileSync(0, 'utf8').replace(/\r?\n$/, '')
  assert.ok(passphrase.length >= 20, 'Use a long unique passphrase of at least 20 characters')
  if (command === '--backup') {
    const key = loadKey()
    const encrypted = key.export({ format: 'pem', type: 'pkcs8', cipher: 'aes-256-cbc', passphrase })
    assert.equal(encoded(createPrivateKey({ key: encrypted, passphrase })), encoded(key))
    writeFileSync(resolve(extra[0]), encrypted, { flag: 'wx', mode: 0o600 })
  } else {
    const key = createPrivateKey({ key: readFileSync(resolve(extra[0])), passphrase })
    assert.equal(key.asymmetricKeyType, 'ed25519')
    const { matchesPublisher } = (await import('../desktop/update-manifest.cjs')).default
    assert.ok(matchesPublisher(createPublicKey(key)), 'This backup belongs to a different publisher')
    saveKey(key)
  }
  console.log('Ed25519 public key:', encoded(loadKey()))
} else if (keyOnly) {
  if (command === '--init') saveKey(generateKeyPairSync('ed25519').privateKey)
  console.log('Ed25519 public key:', encoded(loadKey()))
} else {
  const path = check ? extra.shift() : command
  assert.ok(path && !path.startsWith('--'), 'Pass the reviewed release folder')
  assert.ok(extra.every((arg) => arg === '--desktop-only' || (check && arg === '--latest')),
    'Use --desktop-only for a desktop patch and --latest to check a published release')
  const folder = resolve(path)
  const rev = (ref) => execFileSync('git', ['rev-parse', '--verify', ref], { encoding: 'utf8' }).trim()
  const options = { tree: rev('HEAD^{tree}'), desktopOnly: extra.includes('--desktop-only') }
  if (check) {
    const latest = extra.includes('--latest')
    const { sha256 } = await verifyFeed(folder, options, latest ? fetch : undefined)
    console.log('Verified', latest ? 'GitHub latest and local upload' : 'local upload', sha256)
  } else {
    assert.equal(rev('refs/tags/v' + pkg.version + '^{commit}'), rev('HEAD'), 'Check out the reviewed release tag')
    const output = folder + '-github'
    const { sha256 } = await prepareFeed(folder, output, options, loadKey)
    console.log('Verified installer SHA-256', sha256)
    console.log('Ready to attach to the GitHub release:', output)
  }
}
