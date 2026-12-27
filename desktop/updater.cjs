const { createHash } = require('node:crypto')
const { execFileSync } = require('node:child_process')
const fs = require('node:fs')
const path = require('node:path')
const { writePrivateFile } = require('./preferences.cjs')
const { feed, installerURL, manifestName, verifyManifest, newer, tagOf, allowedURL } = require('./update-manifest.cjs')

const modes = ['manual', 'notify', 'auto']
const updateArgs = ['--updated', '/S', '/currentuser']
function registeredInstall(dir) {
  // The per-user NSIS installer reads this folder even if the running EXE was
  // copied elsewhere. Let Windows compare the Unicode path.
  const reg = path.join(process.env.SystemRoot, 'System32', 'reg.exe')
  const key = 'HKCU\\Software\\0bc644c2-b3db-5a97-80c1-0be16c1980ab'
  try {
    const match = execFileSync(reg, ['query', key, '/f', dir, '/d', '/e', '/reg:64'],
      { windowsHide: true, timeout: 3000, stdio: 'pipe' })
    return /^\s*InstallLocation\s+REG_SZ\s+/im.test(match.toString('latin1'))
  } catch { return false }
}
const maxManifest = 4096
const fail = (reason, published) => { throw Object.assign(Error(reason), { reason, published }) }

// This memory-only session serves one updater, which serializes all requests.
// Electron's fetch response can have an empty url even after a redirect.
function githubFetch(session) {
  session.setUserAgent('ForeverLens', '*')
  session.webRequest.onBeforeRequest(({ url, method }, done) =>
    done({ cancel: method !== 'GET' || !allowedURL(url) }),
  )
  let published
  session.webRequest.onBeforeRedirect(({ url, redirectURL }) => {
    if (url === feed) published = tagOf(redirectURL)
  })
  return async (url, init) => {
    published = undefined
    const { status, body, headers } = await session.fetch(url, init)
    return { status, body, headers, published }
  }
}
function parse(bytes, publicKey) {
  try {
    return verifyManifest(JSON.parse(bytes.toString('utf8')), publicKey)
  } catch {
    fail('integrity')
  }
}
function smallFile(file, limit) {
  try {
    const item = fs.lstatSync(file)
    if (item.isFile() && item.size <= limit) return fs.readFileSync(file)
  } catch {}
}
// Every request has both an idle deadline and a total time limit. The main process
// additionally restricts every redirect in this Electron session.
async function receive(fetch, url, job, limit, consume) {
  const timeout = new AbortController()
  const signal = AbortSignal.any([job, timeout.signal])
  const total = setTimeout(() => timeout.abort(), limit === maxManifest ? 20000 : 1800000)
  const idle = setTimeout(() => timeout.abort(), 45000)
  try {
    const res = await fetch(url, { signal, credentials: 'omit', cache: 'no-store' })
    if (res.status === 404) fail('unavailable', res.published)
    if (res.status !== 200 || !res.body) fail('network')
    if (Number(res.headers.get('content-length')) > limit) fail('integrity')
    let bytes = 0
    for await (const chunk of res.body) {
      signal.throwIfAborted()
      idle.refresh()
      bytes += chunk.length
      if (bytes > limit) fail('integrity')
      await consume(chunk, bytes)
    }
    signal.throwIfAborted()
    return { bytes, published: res.published }
  } finally {
    clearTimeout(total)
    clearTimeout(idle)
    timeout.abort()
  }
}

function createUpdater({ dir, current, fetch, emit, install, blocked, publicKey }) {
  const preference = path.join(dir, 'update-mode')
  const cache = path.join(dir, 'desktop-update')
  const receipt = path.join(cache, manifestName)
  const partial = path.join(cache, 'download.part')
  const setup = path.join(cache, 'ForeverLens-Setup.exe')
  const choice = smallFile(preference, 12)?.toString()
  let mode = modes.includes(choice) ? choice : 'manual'
  let state = { current, mode, phase: 'idle' }
  let release, task, timer, stopped = false, ready = false

  function show(phase, details) {
    const target = release ? { version: release.version, size: release.size } : {}
    state = { current, mode, phase, ...target, ...details }
    if (!stopped) emit(state)
  }
  function localCache() {
    try { return !!fs.lstatSync(cache, { throwIfNoEntry: false })?.isDirectory() } catch { return false }
  }
  function discard() {
    ready = false
    if (!localCache()) return
    for (const file of [receipt, setup]) {
      try { fs.unlinkSync(file) } catch {}
    }
  }
  async function verifyFile(signal) {
    const stat = localCache() && fs.lstatSync(setup, { throwIfNoEntry: false })
    if (!stat || !stat.isFile() || stat.size !== release.size) fail('integrity')
    const hash = createHash('sha256')
    for await (const chunk of fs.createReadStream(setup, { signal })) hash.update(chunk)
    if (hash.digest('hex') !== release.sha256) fail('integrity')
  }
  async function download(signal) {
    show('downloading', { received: 0 })
    fs.mkdirSync(cache, { recursive: true })
    if (!localCache()) fail('disk')
    const { version, size, sha256 } = release
    const url = installerURL(version)
    const hash = createHash('sha256')
    let last = 0
    const output = await fs.promises.open(partial, 'wx', 0o600)
    try {
      try {
        const { bytes } = await receive(fetch, url, signal, size, async (chunk, received) => {
          hash.update(chunk)
          await output.writeFile(chunk)
          if (Date.now() - last > 200 || received === size) {
            last = Date.now()
            show('downloading', { received })
          }
        })
        if (bytes !== size || hash.digest('hex') !== sha256) fail('integrity')
        await output.sync()
      } finally {
        await output.close()
      }
      signal.throwIfAborted()
      fs.renameSync(partial, setup)
      writePrivateFile(receipt, JSON.stringify(release))
      ready = true
      show('ready')
    } finally {
      try { fs.unlinkSync(partial) } catch {}
    }
  }
  async function check(signal) {
    show('checking')
    const chunks = []
    const { published } = await receive(fetch, feed, signal, maxManifest,
      (chunk) => { chunks.push(chunk) })
    signal.throwIfAborted()
    const next = parse(Buffer.concat(chunks), publicKey)
    if (published && published !== next.version) fail('integrity')
    if (ready && next.version === release.version && next.sha256 === release.sha256)
      return show('ready')
    if (ready) discard()
    if (!newer(next.version, current)) {
      release = undefined
      return show('current')
    }
    release = next
    if (mode === 'auto') await download(signal)
    else show('available')
  }
  async function apply(signal) {
    show('installing')
    await verifyFile(signal)
    signal.throwIfAborted()
    const reason = blocked()
    if (reason) fail(reason)
    try {
      await install(setup)
    } catch {
      fail('install')
    }
  }
  async function run(operation) {
    const job = task = new AbortController()
    try {
      await operation(job.signal)
    } catch (error) {
      if (stopped) return
      if (job.signal.aborted) return show(ready ? 'ready' : release ? 'available' : 'idle')
      // A transient network failure must not invalidate a verified offline copy.
      if (ready && state.phase === 'checking') return show('ready', { error: error.reason || 'network' })
      if (ready && !['unsaved', 'busy', 'install'].includes(error.reason)) discard()
      const reason = error.reason || (error.path || error.syscall ? 'disk' : 'network')
      if (state.phase === 'checking') {
        release = undefined
        // Playtests may be ahead of the last release made before signed updates existed.
        // Missing metadata for this or a newer version is still a failure.
        if (reason === 'unavailable' && error.published && newer(current, error.published))
          return show('ahead', { published: error.published })
      }
      show('error', { error: reason })
    } finally {
      task = undefined
    }
  }
  function automatic() {
    if (!stopped && mode !== 'manual' && !task) void run(check)
  }
  function start() {
    // An interrupted partial download is never run. Completed downloads survive
    // quitting and can be installed offline after the signature and file checks.
    try {
      if (localCache()) {
        try { fs.unlinkSync(partial) } catch {}
        const bytes = smallFile(receipt, maxManifest)
        const cached = bytes && parse(bytes, publicKey)
        if (cached && newer(cached.version, current)) {
          release = cached
          ready = true
          void run(async (signal) => {
            show('verifying')
            await verifyFile(signal)
            if (mode === 'manual') show('ready')
            else await check(signal)
          })
        } else discard()
      }
    } catch {
      // An invalid cache must not prevent a normal launch.
      discard()
    }
    timer = setInterval(automatic, 86400000)
    timer.unref()
    automatic()
  }
  async function action(command) {
    if (stopped || state.phase === 'installing') return state
    if (command === 'cancel' && ['checking', 'downloading'].includes(state.phase)) task?.abort()
    else if (!task && modes.includes(command)) {
      writePrivateFile(preference, command)
      mode = command
      state = { ...state, mode }
      emit(state)
      if (mode === 'auto' && release && !ready) void run(download)
      else if (!release) automatic()
    } else if (!task && command === 'check') void run(check)
    else if (!task && command === 'download' && release && !ready) void run(download)
    else if (!task && command === 'install' && ready) void run(apply)
    return state
  }
  function stop() {
    stopped = true
    clearInterval(timer)
    task?.abort()
  }
  return { start, stop, status: () => state, action }
}
module.exports = { createUpdater, githubFetch, registeredInstall, updateArgs }
