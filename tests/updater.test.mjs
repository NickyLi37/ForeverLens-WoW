import test from 'node:test'
import assert from 'node:assert/strict'
import { createHash, generateKeyPairSync, sign } from 'node:crypto'
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, symlinkSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:http'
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
  if (options.web) options = { fetch: options.web.fetch, ...options, web: Object.assign(options.web, { dir }) }
  const updater = createUpdater({
    dir, current: options.current ?? '1.9.9', publicKey, idle: options.idle,
    pause: options.pause ?? (async (ms) => void options.pauses?.push(ms)),
    emit: (s) => {
      phases.push(s.phase)
      options.emitted?.(s)
    },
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

// A real server on this computer. It serves the installer the way a test asks for.
const big = Buffer.from(Array.from({ length: 300000 }, (_, i) => (i * 31 + (i >> 8)) % 251))
const listed = (bytes, patch) =>
  signed({ size: bytes.length, sha256: createHash('sha256').update(bytes).digest('hex'), ...patch })
const pathTo = (dir, name) => join(dir, 'desktop-update', name)
async function server(t, answer) {
  const ranges = [], conditions = []
  let sent = 0
  const listener = createServer((req, res) => {
    ranges.push(req.headers.range ?? '')
    conditions.push(req.headers['if-range'] ?? '')
    const write = res.write.bind(res)
    res.write = (chunk) => { sent += chunk.length; return write(chunk) }
    const from = Number(/^bytes=(\d+)-$/.exec(req.headers.range)?.[1] ?? 0)
    /** Continues the way GitHub's file server does, or as `head` says. */
    const send = (bytes, { status = from ? 206 : 200, stop = bytes.length, head = {} } = {}) => {
      const at = status === 206 ? from : 0
      res.writeHead(status, {
        'content-length': bytes.length - at,
        ...(status === 206 && { 'content-range': `bytes ${at}-${bytes.length - 1}/${bytes.length}` }),
        ...head,
      })
      res.write(bytes.subarray(at, Math.max(at, stop)))
      // The line dies once everything sent so far is on the disk.
      if (stop < bytes.length) void t.waitFor(() => assert.equal(statSync(pathTo(web.dir, 'download.part')).size, Math.max(at, stop)),
        { interval: 2, timeout: 10000 }).then(() => res.destroy(), () => res.destroy())
      else res.end()
    }
    void answer({ req, res, from, send, n: ranges.length })
  })
  await new Promise((resolve) => listener.listen(0, '127.0.0.1', resolve))
  t.after(() => listener.closeAllConnections())
  t.after(() => listener.close())
  const url = 'http://127.0.0.1:' + listener.address().port
  const web = {
    ranges, conditions, list: listed(big), sent: () => sent, dir: '',
    fetch: (to, init) => (to === feed ? Response.json(web.list) : fetch(url, init)),
  }
  return web
}

test('连接断开后接着下，不重下已有的部分，也不需要再点一次', async (t) => {
  const web = await server(t, ({ send, n }) =>
    send(big, { stop: [90000, 90000, 210000, big.length][n - 1], head: { etag: '"one"' } }))
  const pauses = []
  const { updater, installed, wait, phases, dir } = fixture(t, { web, pauses })
  await updater.action('check')
  await wait('available')
  await updater.action('download')
  await wait('ready')
  assert.deepEqual(web.ranges, ['', 'bytes=90000-', 'bytes=90000-', 'bytes=210000-'])
  assert.deepEqual(web.conditions, ['', '"one"', '"one"', '"one"'])
  assert.equal(web.sent(), big.length)
  // The wait grows only while nothing new arrives.
  assert.deepEqual(pauses, [2000, 5000, 2000])
  assert.ok(!phases.includes('error'))
  assert.deepEqual(readdirSync(join(dir, 'desktop-update')).sort(), ['ForeverLens-Setup.exe', manifestName])
  await updater.action('install')
  await t.waitFor(() => assert.equal(installed.length, 1))
  assert.ok(installed[0].equals(big))
})

test('一直连不上时停下来报错，已下载的部分留着，再点就继续', async (t) => {
  let online = true
  const web = await server(t, ({ send }) => send(big, { stop: online ? big.length : 60000 }))
  const pauses = []
  const { updater, wait, dir } = fixture(t, {
    web, pauses, fetch: (url, init) => {
      if (url !== feed && !online && web.ranges.length) throw Error('offline')
      return web.fetch(url, init)
    },
  })
  await updater.action('check')
  await wait('available')
  online = false
  await updater.action('download')
  await wait('error')
  assert.deepEqual(pauses, [2000, 5000, 15000, 60000])
  assert.deepEqual([updater.status().error, updater.status().received], ['network', 60000])
  assert.equal(statSync(pathTo(dir, 'download.part')).size, 60000)
  // A look at the list that fails does not take the beginning away either.
  await updater.action('check')
  await wait('available')
  online = true
  await updater.action('download')
  await wait('ready')
  assert.deepEqual(web.ranges, ['', 'bytes=60000-'])
})

test('可以暂停和继续，关掉程序后从原处继续，手动模式不会自己联网', async (t) => {
  const web = await server(t, ({ res, from, n }) => {
    res.writeHead(from ? 206 : 200, {
      'content-length': big.length - from, etag: '"kept"',
      ...(from && { 'content-range': `bytes ${from}-${big.length - 1}/${big.length}` }),
    })
    res.write(big.subarray(from, n === 3 ? big.length : from + 50000))
    if (n === 3) res.end()
  })
  const first = fixture(t, { web })
  const { dir } = first
  await first.updater.action('check')
  await first.wait('available')
  assert.equal(first.updater.status().received, undefined)
  await first.updater.action('download')
  await t.waitFor(() => assert.equal(first.updater.status().received, 50000))
  await first.updater.action('cancel')
  await first.wait('available')
  assert.equal(first.updater.status().received, 50000)
  await first.updater.action('download')
  await t.waitFor(() => assert.equal(statSync(pathTo(dir, 'download.part')).size, 100000))
  first.updater.stop()
  await new Promise((resolve) => setTimeout(resolve, 30))

  const second = fixture(t, { dir, web })
  second.updater.start()
  assert.deepEqual([second.updater.status().phase, second.updater.status().received], ['available', 100000])
  assert.equal(second.updater.status().version, '1.10.0')
  assert.deepEqual(second.requests, [])
  await second.updater.action('download')
  await second.wait('ready')
  assert.deepEqual(second.requests, [asset])
  assert.deepEqual(web.ranges, ['', 'bytes=50000-', 'bytes=100000-'])
  assert.equal(web.conditions.at(-1), '"kept"')
})

test('自动下载在下次启动时接着下同一版，出了新版就丢掉旧的那一半', async (t) => {
  const web = await server(t, ({ send, from }) => send(big, from ? {} : { stop: 120000 }))
  // The program is closed while it waits for the connection.
  const quit = (options) => fixture(t, { ...options, pause: () => new Promise(() => {}) })
  const first = quit({ web })
  const { dir } = first
  await first.updater.action('auto')
  await t.waitFor(() => assert.equal(first.updater.status().waiting, true))
  first.updater.stop()

  const second = fixture(t, { dir, web })
  second.updater.start()
  await second.wait('ready')
  assert.deepEqual(second.requests, [feed, asset])
  assert.deepEqual(web.ranges, ['', 'bytes=120000-'])
  second.updater.stop()
  rmSync(pathTo(dir, 'ForeverLens-Setup.exe'))

  // The same beginning again, but by now the published version is another one.
  const third = quit({ dir, web })
  third.updater.start()
  await t.waitFor(() => assert.equal(third.updater.status().waiting, true))
  third.updater.stop()
  web.list = listed(big, { version: '1.11.0' })
  const fourth = quit({ dir, web })
  fourth.updater.start()
  await t.waitFor(() => assert.equal(fourth.updater.status().waiting, true))
  assert.equal(fourth.updater.status().version, '1.11.0')
  assert.equal(web.ranges.at(-1), '')
})

test('服务器不支持续传、改了文件或接错位置时从头下，最后仍按签名清单核对', async (t) => {
  const other = Buffer.from(big).fill(7, 100000)
  const cases = {
    // Ignores the range and sends everything again.
    ignores: ({ send, n }) => send(big, n === 1 ? { stop: 100000 } : { status: 200 }),
    // Another file under the same address, which the server says.
    changed: ({ send, req, n }) => n === 1
      ? send(other, { stop: 150000, head: { etag: '"old"' } })
      : send(big, { status: req.headers['if-range'] === '"new"' ? 206 : 200, head: { etag: '"new"' } }),
    // Another file, and the server goes on with it all the same, as GitHub's does. Only its name differs.
    github: ({ send, n }) => send(n === 1 ? other : big,
      { stop: n === 1 ? 150000 : big.length, head: { etag: n === 1 ? '"old"' : '"new"' } }),
    // Another file, and the server says nothing. The halves do not fit together.
    silent: ({ send, n }) => send(n === 1 ? other : big, { stop: n === 1 ? 150000 : big.length }),
    // Continues at the wrong place.
    misplaced: ({ send, res, n }) => {
      if (n !== 2) return send(big, { stop: n === 1 ? 100000 : big.length })
      res.writeHead(206, { 'content-range': `bytes 5-${big.length - 1}/${big.length}` })
      res.end(big.subarray(5))
    },
    // Has nothing behind the place where the download stopped.
    refuses: ({ send, res, n }) => {
      if (n !== 2) return send(big, { stop: n === 1 ? 100000 : big.length })
      res.writeHead(416, { 'content-range': 'bytes */50' })
      res.end()
    },
  }
  for (const [name, answer] of Object.entries(cases)) {
    const web = await server(t, answer)
    const { updater, wait, dir, phases } = fixture(t, { web })
    await updater.action('auto')
    await wait('ready')
    assert.ok(!phases.includes('error'), name)
    assert.ok(readFileSync(pathTo(dir, 'ForeverLens-Setup.exe')).equals(big), name)
    // Two halves that cannot fit are not loaded to the end first.
    assert.equal(phases.filter((phase) => phase === 'verifying').length, name === 'silent' ? 2 : 1, name)
    assert.equal(web.ranges.at(-1), name === 'ignores' || name === 'changed' ? 'bytes=' + (name === 'ignores' ? 100000 : 150000) + '-' : '', name)
  }
})

test('文件一直不对时只重来一次就停下，不留下任何可以安装的东西', async (t) => {
  const other = Buffer.from(big).fill(7, 100000)
  const web = await server(t, ({ send, n }) => send(other, { stop: n === 1 ? 150000 : other.length }))
  const { updater, wait, dir, installed } = fixture(t, { web })
  await updater.action('auto')
  await wait('error')
  assert.equal(updater.status().error, 'integrity')
  assert.deepEqual(web.ranges, ['', 'bytes=150000-', ''])
  assert.equal(updater.status().received, undefined)
  assert.ok(!existsSync(pathTo(dir, 'download.part')) && !existsSync(pathTo(dir, 'ForeverLens-Setup.exe')))
  await updater.action('install')
  assert.deepEqual(installed, [])
})

test('服务器发得比清单多时立刻停下，不管它有没有说明长度', async (t) => {
  for (const announced of [true, false]) {
    let taken = 0
    const web = await server(t, ({ res }) => {
      const more = Buffer.alloc(big.length)
      res.writeHead(200, announced ? { 'content-length': big.length * 3 } : {})
      for (let i = 0; i < 3; i++) res.write(more, () => { taken += more.length })
      res.end()
    })
    const { updater, wait, dir } = fixture(t, { web })
    await updater.action('auto')
    await wait('error')
    assert.equal(updater.status().error, 'integrity')
    assert.deepEqual(web.ranges, [''])
    assert.ok(!existsSync(pathTo(dir, 'download.part')))
  }
})

test('下载没有总时限，只有一段时间没有数据才算断线', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const part = 5000
  const bodies = []
  const { updater, phases, dir } = fixture(t, {
    fetch: (url, { signal, headers }) => {
      if (url === feed) return Response.json(listed(big))
      const from = Number(/\d+/.exec(headers?.Range) ?? 0)
      const body = new ReadableStream({
        start(controller) {
          bodies.push((bytes, last) => {
            controller.enqueue(new Uint8Array(bytes))
            if (last) controller.close()
          })
          signal.addEventListener('abort', () => { try { controller.error(signal.reason) } catch {} })
        },
      })
      return new Response(body, from
        ? { status: 206, headers: { 'content-range': `bytes ${from}-${big.length - 1}/${big.length}` } } : {})
    },
  })
  const opened = (n) => t.waitFor(() => assert.equal(bodies.length, n), { interval: 2 })
  const arrived = (n) => t.waitFor(() => assert.equal(statSync(pathTo(dir, 'download.part')).size, n), { interval: 2 })
  await updater.action('auto')
  await opened(1)
  // 40 seconds between two pieces, and 40 minutes in all.
  for (let at = 0; at < big.length - part; at += part) {
    t.mock.timers.tick(40000)
    bodies[0](big.subarray(at, at + part))
    await arrived(at + part)
  }
  t.mock.timers.tick(44000)
  await new Promise((resolve) => setImmediate(resolve))
  assert.deepEqual([updater.status().phase, bodies.length], ['downloading', 1])
  // Silence ends the connection, not the download.
  t.mock.timers.tick(1000)
  await opened(2)
  bodies[1](big.subarray(big.length - part), true)
  await t.waitFor(() => assert.equal(updater.status().phase, 'ready'))
  assert.ok(!phases.includes('error'))
})

test('留下的半个文件要有签过名的清单，伪造的清单和指向别处的链接都不用', async (t) => {
  const web = await server(t, ({ send }) => send(big))
  const cache = (dir, list) => {
    mkdirSync(join(dir, 'desktop-update'), { recursive: true })
    writeFileSync(pathTo(dir, 'download.json'), JSON.stringify({ list }))
  }
  const left = [
    [{ ...listed(big), version: '1.11.0' }, '1.9.9'],
    [listed(big), '1.10.0'],
    [undefined, '1.9.9'],
  ]
  for (const [list, current] of left) {
    const run = fixture(t, { current, web })
    cache(run.dir, list)
    writeFileSync(pathTo(run.dir, 'download.part'), 'beginning')
    run.updater.start()
    assert.equal(run.updater.status().phase, 'idle')
    assert.deepEqual(readdirSync(join(run.dir, 'desktop-update')), [])
  }
  if (process.platform === 'win32') return
  const { updater, dir, wait } = fixture(t, { web })
  const elsewhere = join(dir, 'letter.txt')
  writeFileSync(elsewhere, 'mine')
  cache(dir, listed(big))
  symlinkSync(elsewhere, pathTo(dir, 'download.part'))
  await updater.action('auto')
  await wait('ready')
  assert.equal(readFileSync(elsewhere, 'utf8'), 'mine')
})

test('别处下载的安装包要和签名清单逐字节一致才能安装，清单可以放在旁边', async (t) => {
  const offline = async () => { throw Error('offline') }
  const shelf = mkdtempSync(join(tmpdir(), 'foreverlens-shelf-'))
  t.after(() => rmSync(shelf, { recursive: true, force: true }))
  const file = join(shelf, '无限战纪 1.10.0 安装包.exe')
  const list = join(shelf, 'ForeverLens-windows-x64 (1).json')
  const refused = async (options, reason) => {
    const run = fixture(t, options)
    run.updater.choose(file)
    await run.wait('error')
    assert.equal(run.updater.status().error, reason)
    await run.updater.action('install')
    assert.deepEqual(run.installed, [])
    assert.ok(!existsSync(pathTo(run.dir, 'ForeverLens-Setup.exe')) && !existsSync(pathTo(run.dir, 'chosen.part')))
  }
  writeFileSync(file, setup)
  // Without a connection and without a list there is nothing to compare with.
  await refused({ fetch: offline }, 'unlisted')
  // The published list is as good.
  const online = fixture(t)
  online.updater.choose(file)
  await online.wait('ready')
  assert.deepEqual(online.requests, [feed])
  // A list beside the file works without a connection. The copy is installed, not the file.
  writeFileSync(list, JSON.stringify(signed()))
  const run = fixture(t, { fetch: offline })
  run.updater.choose(file)
  await run.wait('ready')
  assert.equal(run.updater.status().version, '1.10.0')
  assert.deepEqual(run.requests, [])
  writeFileSync(file, 'something else')
  await run.updater.action('install')
  await t.waitFor(() => assert.deepEqual(run.installed, [setup]))
  // It is there at the next start like a downloaded one.
  const later = fixture(t, { dir: run.dir, fetch: offline })
  later.updater.start()
  await later.wait('ready')
  // A changed file, a list somebody has changed or signed, and an installer that is not newer.
  await refused({ fetch: offline }, 'mismatch')
  await refused({}, 'mismatch')
  writeFileSync(file, setup)
  writeFileSync(list, JSON.stringify({ ...signed(), version: '9.9.9' }))
  await refused({ fetch: offline }, 'unlisted')
  writeFileSync(list, JSON.stringify(signed()))
  await refused({ fetch: offline, current: '1.10.0' }, 'old')
  await refused({ fetch: offline, current: '2.0.0' }, 'old')
  // A refused file leaves the installer that is ready alone.
  writeFileSync(file, 'something else')
  later.updater.choose(file)
  await later.wait('error')
  assert.deepEqual([later.updater.status().ready, later.updater.status().version], [true, '1.10.0'])
  await later.updater.action('install')
  await t.waitFor(() => assert.deepEqual(later.installed, [setup]))
})

test('清单是别的版本的就说没找到清单，版本对得上而内容不对才让人重新下载', async (t) => {
  const offline = async () => { throw Error('offline') }
  const shelf = mkdtempSync(join(tmpdir(), 'foreverlens-shelf-'))
  t.after(() => rmSync(shelf, { recursive: true, force: true }))
  const says = async (name, bytes, options) => {
    const file = join(shelf, name)
    writeFileSync(file, bytes)
    const { updater, wait } = fixture(t, options)
    updater.choose(file)
    await wait('error')
    return updater.status().error
  }
  const list = (patch) => writeFileSync(join(shelf, manifestName), JSON.stringify(patch))
  const good = 'ForeverLens-Setup-1.10.0-x64.exe', half = setup.subarray(1)
  const older = signed({ version: '1.9.8', sha256: '0'.repeat(64) })
  // The list of an earlier download still lies there, or GitHub is not that far yet.
  list(older)
  assert.equal(await says(good, setup, { fetch: offline }), 'unlisted')
  assert.equal(await says(good, setup, { fetch: async () => Response.json(older) }), 'unlisted')
  assert.equal(await says(good, half, { fetch: async () => Response.json(signed()) }), 'mismatch')
  assert.equal(await says('ForeverLens-Setup-1.9.0-x64.exe', half), 'old', 'whatever its list would say')
  list(signed())
  assert.equal(await says(good, half, { fetch: offline }), 'mismatch')
  // A name without a version does not tell, but there the list says enough.
  assert.equal(await says('setup.exe', half, { fetch: offline }), 'mismatch')
})

test('已核对的安装包比 GitHub 上的新时留着，复制到一半退出的那份下次启动时清掉', async (t) => {
  const shelf = mkdtempSync(join(tmpdir(), 'foreverlens-shelf-'))
  t.after(() => rmSync(shelf, { recursive: true, force: true }))
  const file = join(shelf, 'ForeverLens-Setup-1.10.0-x64.exe')
  writeFileSync(file, setup)
  writeFileSync(join(shelf, manifestName), JSON.stringify(signed()))
  const options = { fetch: async () => Response.json(signed({ version: '1.9.9' })) }
  const first = fixture(t, options)
  first.updater.choose(file)
  await first.wait('ready')
  await first.updater.action('notify')
  first.updater.stop()
  writeFileSync(pathTo(first.dir, 'chosen.part'), 'half of it')
  const second = fixture(t, { ...options, dir: first.dir })
  second.updater.start()
  await t.waitFor(() => assert.deepEqual([second.requests, second.updater.status().phase], [[feed], 'ready']))
  assert.equal(second.updater.status().version, '1.10.0')
  assert.deepEqual(readdirSync(join(first.dir, 'desktop-update')).sort(), ['ForeverLens-Setup.exe', manifestName].sort())
  await second.updater.action('install')
  await t.waitFor(() => assert.deepEqual(second.installed, [setup]))
})
