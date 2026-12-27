// Installs the finished installer, starts the app from where it landed and removes it again:
// first over an earlier version, if one is given, then in a folder of one's own choice. It would
// replace and remove the ForeverLens you use, so it only runs on GitHub's machines.
import { execFileSync, spawnSync } from 'node:child_process'
import { generateKeyPairSync } from 'node:crypto'
import { createReadStream, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { setTimeout } from 'node:timers/promises'
import path from 'node:path'
import assert from 'node:assert/strict'
import pkg from '../package.json' with { type: 'json' }
import { prepareFeed } from '../scripts/update-feed.mjs'
import { feed, installerURL, manifestName } from '../desktop/update-manifest.cjs'
import { createUpdater, registeredInstall, updateArgs } from '../desktop/updater.cjs'

const { APPDATA, GITHUB_ACTIONS, LOCALAPPDATA, RUNNER_TEMP, USERPROFILE } = process.env
assert.ok(GITHUB_ACTIONS === 'true' && process.platform === 'win32', 'Only for a Windows machine at GitHub')
const built = path.resolve('release/win-unpacked')
const name = 'ForeverLens-Setup-' + pkg.version + '-x64.exe'
const setup = path.resolve('release/ForeverLens-' + pkg.version + '-full', name)
const usual = path.join(LOCALAPPDATA, 'Programs', 'ForeverLens')
const spare = path.join(LOCALAPPDATA, 'foreverlens-updater')
const links = [
  path.join(USERPROFILE, 'Desktop'),
  path.join(APPDATA, 'Microsoft', 'Windows', 'Start Menu', 'Programs'),
].map((dir) => path.join(dir, '无限战纪 ForeverLens.lnk'))

const members = (dir) =>
  readdirSync(dir, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => path.relative(dir, path.join(entry.parentPath, entry.name)))
    .sort()
function run(program, ...args) {
  // NSIS takes everything after /D= as the folder and wants no quotes around it.
  const { error, status } = spawnSync(program, args, {
    argv0: '"' + program + '"', windowsVerbatimArguments: true, stdio: 'inherit', timeout: 300000,
  })
  assert.ifError(error)
  assert.equal(status, 0, path.basename(program) + ' ended with ' + status)
}
function works(dir) {
  assert.ok(registeredInstall(dir) && !registeredInstall(path.join(dir, 'copy')), 'Wrong NSIS update location')
  const own = /^(?:Uninstall ForeverLens\.exe|uninstallerIcon\.ico)$/
  assert.deepEqual(members(dir).filter((file) => !own.test(file)), members(built))
  for (const file of members(built))
    assert.ok(readFileSync(path.join(dir, file)).equals(readFileSync(path.join(built, file))), file)
  for (const link of links) assert.ok(existsSync(link), 'Missing ' + link)
  assert.ok(!existsSync(spare), 'The installer left a copy of itself')
  const args = ['--experimental-strip-types', 'tests/smoke.mjs', path.join(dir, 'ForeverLens.exe')]
  execFileSync(process.execPath, args, { stdio: 'inherit' })
}
async function remove(dir) {
  run(path.join(dir, 'Uninstall ForeverLens.exe'), '/S')
  // It goes on from a copy of itself after this first process has ended.
  const rest = () => [dir, ...links].filter(existsSync)
  for (let i = 0; i < 120 && rest().length; i++) await setTimeout(500)
  assert.deepEqual(rest(), [], 'The uninstaller left something')
}

// Use the full release kit, a temporary key and local streams. The application
// keeps its real public key. No network, publishing or signing secret in CI.
async function upgrade() {
  const { privateKey, publicKey } = generateKeyPairSync('ed25519')
  const dir = mkdtempSync(path.join(RUNNER_TEMP, 'ForeverLens-update-'))
  const upload = path.join(dir, 'upload')
  const tree = execFileSync('git', ['rev-parse', 'HEAD^{tree}'], { encoding: 'utf8' }).trim()
  await prepareFeed(path.dirname(setup), upload, { tree, publicKey }, () => privateKey)
  const requests = []
  let downloaded
  const updater = createUpdater({
    dir, current: '1.0.2', publicKey, emit() {}, blocked() {},
    fetch: (url) => {
      requests.push(url)
      assert.ok(url === feed || url === installerURL(pkg.version))
      return new Response(createReadStream(path.join(upload, url === feed ? manifestName : name)))
    },
    install: (file) => { downloaded = file },
  })
  const confirm = async (test) => {
    for (let n = 0; n < 1200; n++) {
      const { phase, error } = updater.status()
      if (phase === 'error') assert.fail(error)
      if (test(phase)) return
      await setTimeout(100)
    }
    assert.fail('Timed out waiting for the update')
  }
  try {
    await updater.action('auto')
    await confirm((phase) => phase === 'ready')
    assert.deepEqual(requests, [feed, installerURL(pkg.version)])
    assert.equal(downloaded, undefined)
    await updater.action('install')
    await confirm(() => downloaded)
  } finally {
    updater.stop()
  }
  // works() launches the application with a separate test profile in place of --force-run.
  run(downloaded, ...updateArgs)
  console.log('PASS staged, checked, downloaded and installed the full update after confirmation')
}

const settings = path.join(APPDATA, 'ForeverLens', 'installer-test.txt')
mkdirSync(path.dirname(settings), { recursive: true })
writeFileSync(settings, 'TEST')
const earlier = process.argv[2]
if (earlier) {
  run(path.resolve(earlier), '/S')
  assert.ok(existsSync(path.join(usual, 'ForeverLens.exe')), 'The earlier version is not where it should be')
  await upgrade()
} else run(setup, '/S')
works(usual)
await remove(usual)
console.log('PASS installed ' + (earlier ? 'over an earlier version' : 'in the usual folder') + ', started, removed')
const chosen = path.join(RUNNER_TEMP, 'fl 测试', 'ForeverLens')
run(setup, '/S', '/D=' + chosen)
works(chosen)
// Same flags as the in-app update, except automatic relaunch. works() starts
// the updated app under a temporary profile and checks the chosen location.
run(setup, ...updateArgs)
works(chosen)
await remove(chosen)
assert.equal(readFileSync(settings, 'utf8'), 'TEST')
console.log('PASS installed in a chosen folder, started, removed, settings kept')
