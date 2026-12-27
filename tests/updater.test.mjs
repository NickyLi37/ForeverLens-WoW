import test from 'node:test'
import assert from 'node:assert/strict'
import { createHash, generateKeyPairSync, sign } from 'node:crypto'
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createUpdater, githubFetch } from '../desktop/updater.cjs'
import { allowedURL, manifestName, newer, signedBytes, verifyManifest } from '../desktop/update-manifest.cjs'

// Only temporary keys and synthetic bytes. No network, real installer or game files.
const { privateKey, publicKey } = generateKeyPairSync('ed25519')
const setup = Buffer.from('synthetic installer')
const releases = 'https://github.com/NickyLi37/ForeverLens-WoW/releases/'
const feed = releases + 'latest/download/' + manifestName
const asset = releases + 'download/v1.10.0/ForeverLens-Setup-1.10.0-x64.exe'
function signed(patch = {}) {
  const data = {
    product: 'ForeverLens', platform: 'windows-x64', version: '1.10.0',
    size: setup.length, sha256: createHash('sha256').update(setup).digest('hex'), ...patch,
  }
  return { ...data, signature: sign(null, signedBytes(data), privateKey).toString('base64') }
}

test('更新清单要有正确签名，合法签名也不能跨产品、跨平台或使用非正式版本', () => {
  const data = signed()
  verifyManifest(data, publicKey)
  assert.throws(() => verifyManifest(data, generateKeyPairSync('ed25519').publicKey))
  for (const patch of [{ version: '1.10.1' }, { size: 42 }, { sha256: '0'.repeat(64) }, { signature: '' }])
    assert.throws(() => verifyManifest({ ...data, ...patch }, publicKey))
  for (const patch of [
    { product: 'Other' }, { platform: 'mac' }, { version: '1.10.0-beta' }, { version: '../1.10.0' },
    { url: 'https://example.org/setup.exe' }, { size: 0 }, { size: Number.MAX_SAFE_INTEGER }, { sha256: 'bad' },
  ])
    assert.throws(() => verifyManifest(signed(patch), publicKey))
  assert.ok(newer('1.10.0', '1.9.9'))
  assert.ok(!newer('1.9.9', '1.10.0'))
  assert.ok(!newer('1.10.0', '1.10.0'))
})

test('更新请求和跳转只允许指定的 HTTPS 地址', () => {
  for (const url of [feed, asset, releases + 'download/v1.10.0/' + manifestName,
    'https://release-assets.githubusercontent.com/github-production-release-asset/1'])
    assert.ok(allowedURL(url), url)
  for (const url of [
    feed.replace('https:', 'http:'), feed.replace('NickyLi37', 'another'),
    feed.replace('github.com', 'github.com.example'), feed.replace('github.com', 'github.com:8443'),
    feed.replace('github.com', 'user@github.com'), 'file:///setup.exe',
    asset + '?token=x', asset.replace('/v1.10.0/', '/v1.10.1/'), releases + 'download/v1.10.0/other.exe',
    'https://release-assets.githubusercontent.com/other', feed + '/extra',
  ])
    assert.ok(!allowedURL(url), url)
})

function fixture(t, options = {}) {
  const dir = options.dir ?? mkdtempSync(join(tmpdir(), 'foreverlens-update-'))
  const requests = [], installed = [], phases = []
  const updater = createUpdater({
    dir, current: options.current ?? '1.9.9', publicKey,
    emit: (s) => phases.push(s.phase),
    blocked: () => options.blocked,
    install: (file) => installed.push(readFileSync(file)),
    fetch: async (url, init) => {
      requests.push(String(url))
      if (options.fetch) return options.fetch(String(url), init)
      return String(url) === feed ? Response.json(signed()) : new Response(setup)
    },
  })
  t.after(() => {
    updater.stop()
    if (!options.dir) rmSync(dir, { recursive: true, force: true, maxRetries: 4 })
  })
  const wait = (phase) => t.waitFor(() => assert.equal(updater.status().phase, phase), { interval: 10 })
  return { updater, requests, installed, phases, wait, dir }
}

test('默认不联网，开启提醒只查版本，手动下载后须先保存再确认安装', async (t) => {
  const options = { blocked: 'unsaved' }
  const { updater, requests, installed, phases, wait } = fixture(t, options)
  await updater.start()
  assert.equal(updater.status().mode, 'manual')
  assert.deepEqual(requests, [])
  await updater.action('notify')
  await wait('available')
  assert.deepEqual(requests, [feed])
  assert.equal(updater.status().version, '1.10.0')
  await updater.action('download')
  await wait('ready')
  assert.deepEqual(requests, [feed, asset])
  assert.ok(phases.includes('checking') && phases.includes('downloading'))
  await updater.action('install')
  await wait('error')
  assert.equal(updater.status().error, 'unsaved')
  assert.deepEqual(installed, [])
  options.blocked = 'busy'
  await updater.action('install')
  await wait('error')
  assert.equal(updater.status().error, 'busy')
  assert.deepEqual(installed, [])
  options.blocked = null
  await updater.action('install')
  await t.waitFor(() => assert.deepEqual(installed, [setup]))
  await updater.action('install')
  assert.equal(installed.length, 1)
})

test('稍后安装时可重新检查，断网保留已验证的包，发现新版可跳过旧包', async (t) => {
  const options = {}
  const { updater, requests, installed, wait } = fixture(t, options)
  await updater.action('auto')
  await wait('ready')
  options.fetch = async () => { throw Error('offline') }
  await updater.action('check')
  await wait('ready')
  assert.equal(updater.status().error, 'network')
  options.fetch = (url) => url === feed ? Response.json(signed({ version: '2.0.1' })) : new Response(setup)
  await updater.action('check')
  await wait('ready')
  assert.equal(updater.status().version, '2.0.1')
  assert.equal(requests.at(-1), releases + 'download/v2.0.1/ForeverLens-Setup-2.0.1-x64.exe')
  assert.deepEqual(installed, [])
})

test('自动下载不会重启，安装前再次核对磁盘上的内容', async (t) => {
  const { updater, requests, installed, wait, dir } = fixture(t)
  await updater.action('auto')
  await wait('ready')
  assert.deepEqual(requests, [feed, asset])
  assert.deepEqual(installed, [])
  const file = readdirSync(dir, { recursive: true }).find((name) => name.endsWith('.exe'))
  writeFileSync(join(dir, file), Buffer.alloc(setup.length))
  await updater.action('install')
  await wait('error')
  assert.equal(updater.status().error, 'integrity')
  assert.deepEqual(installed, [])
})

test('手动模式下重启能离线恢复已验证的下载，升级后清理旧包', async (t) => {
  const first = fixture(t)
  const { dir } = first
  await first.updater.action('check')
  await first.wait('available')
  await first.updater.action('download')
  await first.wait('ready')
  first.updater.stop()

  const second = fixture(t, { dir })
  second.updater.start()
  await second.wait('ready')
  assert.equal(second.updater.status().version, '1.10.0')
  assert.deepEqual(second.requests, [])
  assert.deepEqual(second.installed, [])
  second.updater.stop()

  const upgraded = fixture(t, { dir, current: '1.10.0' })
  upgraded.updater.start()
  assert.equal(upgraded.updater.status().phase, 'idle')
  assert.deepEqual(upgraded.requests, [])
  assert.ok(!readdirSync(dir, { recursive: true }).some((file) => file.endsWith('.exe') || file.endsWith(manifestName)))
})

test('自动检查偏好在重启后生效，取消授权后不再联网', async (t) => {
  const first = fixture(t)
  const { dir } = first
  await first.updater.action('notify')
  await first.wait('available')
  first.updater.stop()

  const second = fixture(t, { dir })
  second.updater.start()
  await second.wait('available')
  assert.equal(second.updater.status().mode, 'notify')
  assert.deepEqual(second.requests, [feed])
  await second.updater.action('manual')
  second.updater.stop()

  const third = fixture(t, { dir })
  third.updater.start()
  assert.equal(third.updater.status().mode, 'manual')
  assert.deepEqual(third.requests, [])
})

test('GitHub 旧版未发布更新清单时只显示版本，缺失同版、新版或版本不符的清单均拒绝下载', async (t) => {
  let before, redirect, version = '1.3.2', data
  const fetch = githubFetch({
    setUserAgent() {},
    webRequest: {
      onBeforeRequest: (fn) => { before = fn },
      onBeforeRedirect: (fn) => { redirect = fn },
    },
    fetch: async (url) => {
      if (version) redirect({ url, redirectURL: releases + 'download/v' + version + '/' + manifestName })
      return data ? Response.json(data) : new Response(null, { status: 404 })
    },
  })
  before({ url: asset, method: 'POST' }, ({ cancel }) => assert.ok(cancel))
  before({ url: feed, method: 'GET' }, ({ cancel }) => assert.ok(!cancel))
  before({ url: 'https://example.org', method: 'GET' }, ({ cancel }) => assert.ok(cancel))
  const { updater, wait, requests } = fixture(t, { fetch })
  await updater.action('auto')
  await wait('ahead')
  assert.equal(updater.status().published, '1.3.2')
  assert.equal(updater.status().version, undefined)
  await updater.action('install')
  await updater.action('download')
  for (version of ['', '1.9.9', '1.10.0', '1.10.0-beta', '2.0.0']) {
    await updater.action('check')
    await wait('error')
    assert.equal(updater.status().error, 'unavailable')
  }
  data = signed()
  await updater.action('check')
  await wait('error')
  assert.equal(updater.status().error, 'integrity')
  assert.deepEqual(requests, Array(7).fill(feed))
})

test('清单缺失和响应过大都不会误报为已是最新版', async (t) => {
  const options = { fetch: () => new Response(null, { status: 404 }) }
  const { updater, wait, requests } = fixture(t, options)
  await updater.action('check')
  await wait('error')
  assert.equal(updater.status().error, 'unavailable')
  // A valid, signed JSON object with extra whitespace and no Content-Length.
  options.fetch = () => new Response(JSON.stringify(signed()) + ' '.repeat(8192))
  await updater.action('check')
  await wait('error')
  assert.equal(updater.status().error, 'integrity')
  assert.deepEqual(requests, [feed, feed])
})

test('断网后可以重试，旧版本不会触发下载', async (t) => {
  const options = { fetch: async () => { throw Error('offline') } }
  const { updater, requests, wait } = fixture(t, options)
  await updater.action('auto')
  await wait('error')
  assert.equal(updater.status().error, 'network')
  options.fetch = () => Response.json(signed({ version: '1.9.8' }))
  await updater.action('check')
  await wait('current')
  assert.deepEqual(requests, [feed, feed])
})

test('清单被篡改时，即使开启自动下载也不会请求安装包', async (t) => {
  const { updater, requests, installed, wait } = fixture(t, {
    fetch: () => Response.json({ ...signed(), version: '2.0.0' }),
  })
  await updater.action('auto')
  await wait('error')
  assert.equal(updater.status().error, 'integrity')
  assert.deepEqual(requests, [feed])
  assert.deepEqual(installed, [])
})

test('下载中取消会终止请求，重试时拒绝长度相同但校验不符的文件', async (t) => {
  let signal
  const options = {
    fetch: (url, init) => {
      if (url === feed) return Response.json(signed())
      signal = init.signal
      return new Promise((_, reject) => signal.addEventListener('abort', () => reject(signal.reason)))
    },
  }
  const { updater, installed, wait, phases } = fixture(t, options)
  await updater.action('auto')
  await t.waitFor(() => assert.ok(signal))
  await updater.action('cancel')
  await wait('available')
  assert.ok(signal.aborted)
  options.fetch = () => new Response(Buffer.alloc(setup.length))
  await updater.action('download')
  await wait('error')
  assert.equal(updater.status().error, 'integrity')
  assert.ok(!phases.includes('ready'))
  assert.deepEqual(installed, [])
})
