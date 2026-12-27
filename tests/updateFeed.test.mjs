import test from 'node:test'
import assert from 'node:assert/strict'
import { createHash, generateKeyPairSync } from 'node:crypto'
import { existsSync, mkdtempSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import pkg from '../package.json' with { type: 'json' }
import { prepareFeed, verifyFeed } from '../scripts/update-feed.mjs'
import { feed, installerName, installerURL, manifestName } from '../desktop/update-manifest.cjs'
import { createUpdater } from '../desktop/updater.cjs'

const { version, addonVersion } = pkg
const { privateKey, publicKey } = generateKeyPairSync('ed25519')
const tree = 'a'.repeat(40)
const options = { tree, publicKey }
const setup = installerName(version)
const config = 'BUILD-INFO.json'
const sums = 'SHA256SUMS'
const probe = 'ForeverLens-Probe-' + addonVersion + '.zip'
const optional = ['ForeverLens-Addon-' + addonVersion + '.zip', 'ForeverLens-Offline-' + version + '.zip']
const hash = (bytes) => createHash('sha256').update(bytes).digest('hex')
function fixture(t) {
  const root = mkdtempSync(join(tmpdir(), 'foreverlens-feed-'))
  t.after(() => rmSync(root, { recursive: true, force: true, maxRetries: 5 }))
  const kit = join(root, 'tag')
  const upload = kit + '-github'
  mkdirSync(kit)
  const info = {
    product: 'ForeverLens', platform: 'windows-x64', profile: 'full', distribution: 'public-full-art',
    version, addonVersion, desktopOnly: false, sourceGitTree: tree,
  }
  writeFileSync(join(kit, config), JSON.stringify(info))
  for (const name of [...optional, probe, setup, 'ForeverLens-Source-' + version + '.zip'])
    writeFileSync(join(kit, name), 'Example only ' + name)
  const index = (folder) => writeFileSync(join(folder, sums), readdirSync(folder).sort()
    .filter((f) => f !== sums).map((f) => hash(readFileSync(join(folder, f))) + '  ' + f + '\n').join(''))
  index(kit)
  return { kit, upload, index, root }
}

test('发布目录、清单、GitHub 跳转与客户端用同一份安装包，保留标签产物并排除诊断插件', async (t) => {
  const { kit, upload, root } = fixture(t)
  const original = readFileSync(join(kit, sums))
  const manifest = await prepareFeed(kit, upload, options, () => privateKey)
  assert.deepEqual(readFileSync(join(kit, sums)), original)
  assert.equal(existsSync(join(kit, manifestName)), false)
  assert.equal(existsSync(join(upload, probe)), false)
  assert.equal(readdirSync(upload).length, 7)
  await assert.rejects(prepareFeed(kit, upload, options, () => privateKey), /fresh output/)
  const versioned = feed.replace('latest/download/', 'download/v' + version + '/')
  const asset = installerURL(version)
  const blob = 'https://release-assets.githubusercontent.com/github-production-release-asset/123/installer'
  const requests = []
  const request = (url, init) => {
    requests.push(url)
    assert.equal(init.credentials, 'omit')
    assert.equal(init.redirect, 'manual')
    if (url === feed) return Response.redirect(versioned)
    if (url === asset) return Response.redirect(blob, 307)
    assert.ok(url === versioned || url === blob)
    return new Response(readFileSync(join(upload, url === blob ? setup : manifestName)))
  }
  assert.equal((await verifyFeed(upload, options, request)).sha256, manifest.sha256)
  assert.deepEqual(requests, [feed, versioned, asset, blob])
  const installs = []
  const updater = createUpdater({
    dir: root, current: '0.0.0', publicKey, blocked() {}, emit() {},
    fetch: async (url) => new Response(readFileSync(join(upload, url === feed ? manifestName : setup))),
    install: (file) => installs.push(hash(readFileSync(file))),
  })
  t.after(() => updater.stop())
  await updater.action('auto')
  await t.waitFor(() => assert.equal(updater.status().phase, 'ready'))
  assert.deepEqual(installs, [])
  await updater.action('install')
  await t.waitFor(() => assert.deepEqual(installs, [manifest.sha256]))
})

test('只发桌面端时去掉原插件和离线包，拒绝跳出仓库、附件被替换或改用另一把密钥', async (t) => {
  const { kit, upload } = fixture(t)
  const patch = { ...options, desktopOnly: true }
  await prepareFeed(kit, upload, patch, () => privateKey)
  assert.equal(readdirSync(upload).length, 5)
  for (const file of optional) assert.ok(!existsSync(join(upload, file)))
  await verifyFeed(upload, patch)
  await assert.rejects(verifyFeed(upload, { ...patch, publicKey: undefined }), /signature/)
  await assert.rejects(verifyFeed(upload, patch, () => Response.redirect('https://example.org/setup')), /redirect/)
  await assert.rejects(verifyFeed(upload, patch, () => Response.redirect(
    feed.replace('latest/download/', 'download/v0.0.1/'))), /Another release/)
  await assert.rejects(verifyFeed(upload, patch, (url) => new Response(url === feed
    ? readFileSync(join(upload, manifestName)) : Buffer.alloc(readFileSync(join(upload, setup)).length))), /differs/)
})

test('错误的构建、未列出的文件、被替换的安装包和改写的校验表都不能用于发布', async (t) => {
  const { kit, upload, index } = fixture(t)
  const unexpected = join(kit, 'private.txt')
  const reject = async (settings) => {
    let loaded = false
    await assert.rejects(prepareFeed(kit, upload, settings, () => { loaded = true; return privateKey }))
    assert.ok(!loaded && !existsSync(upload))
  }
  await reject({ ...options, tree: 'b'.repeat(40) })
  writeFileSync(unexpected, 'not for release')
  await reject(options)
  rmSync(unexpected)
  writeFileSync(join(kit, setup), 'different build')
  await reject(options)
  index(kit)
  await prepareFeed(kit, upload, options, () => privateKey)
  writeFileSync(join(upload, setup), 'replaced after staging')
  index(upload)
  await assert.rejects(verifyFeed(upload, options), /does not describe/)
})
