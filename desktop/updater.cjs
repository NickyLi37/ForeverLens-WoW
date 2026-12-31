const { execFileSync } = require('node:child_process')
const fs = require('node:fs')
const path = require('node:path')
const { fail, reasonOf, receive, digest, lengthOf, load } = require('./download.cjs')
const { writePrivateFile } = require('./preferences.cjs')
const { feed, installerURL, manifestName, verifyManifest, newer, tagOf, allowedURL } = require('./update-manifest.cjs')

const modes = ['manual', 'notify', 'auto']
/** One choice for the program and the guide data. */
const modeFile = (dir) => path.join(dir, 'update-mode')
function readMode(dir) {
  const choice = smallFile(modeFile(dir), 12)?.toString()
  return modes.includes(choice) ? choice : 'manual'
}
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

// This memory-only session serves one updater, which serializes all requests. It reaches only the
// addresses that `allowed` knows. Electron's response can have an empty url even after a redirect.
function githubFetch(session, allowed = allowedURL) {
  session.setUserAgent('ForeverLens', '*')
  session.webRequest.onBeforeRequest(({ url, method }, done) =>
    done({ cancel: method !== 'GET' || !allowed(url) }),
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

function createUpdater({ dir, current, fetch, emit, install, blocked, publicKey, idle, pause }) {
  const cache = path.join(dir, 'desktop-update')
  // The signed list of the installer that is complete, and of the one that is not.
  const receipt = path.join(cache, manifestName)
  const begun = path.join(cache, 'download.json')
  const partial = path.join(cache, 'download.part')
  const copy = path.join(cache, 'chosen.part')
  const setup = path.join(cache, 'ForeverLens-Setup.exe')
  let mode = readMode(dir)
  let state = { current, mode, phase: 'idle' }
  let release, tag, task, timer, stopped = false, ready = false

  function show(phase, details) {
    const target = release ? { version: release.version, size: release.size } : {}
    const received = held()
    state = {
      current, mode, phase, ...target, ...(ready && { ready }), ...(received && { received }), ...details,
    }
    if (!stopped) emit(state)
  }
  function localCache() {
    try { return !!fs.lstatSync(cache, { throwIfNoEntry: false })?.isDirectory() } catch { return false }
  }
  /** How much of the installer is here. It belongs to `release` and has not been checked yet. */
  function held() {
    try { return release && !ready && localCache() ? lengthOf(partial) : 0 } catch { return 0 }
  }
  function remove(...files) {
    if (!localCache()) return
    for (const file of files) {
      try { fs.unlinkSync(file) } catch {}
    }
  }
  function discard() {
    ready = false
    remove(receipt, setup)
  }
  function drop() {
    tag = undefined
    remove(partial, begun)
  }
  /** What an earlier start has left. A list without a valid signature or a newer version counts for nothing. */
  function known(file, pick = (data) => data) {
    const bytes = localCache() && smallFile(file, maxManifest)
    if (!bytes) return
    try {
      const data = JSON.parse(bytes.toString('utf8'))
      const list = verifyManifest(pick(data), publicKey)
      if (newer(list.version, current)) return { list, tag: typeof data.tag === 'string' ? data.tag : undefined }
    } catch {}
  }
  function resume() {
    const kept = known(begun, (data) => data.list)
    release = kept?.list
    tag = kept?.tag
    if (held()) return true
    release = undefined
    drop()
    return false
  }
  async function verifyFile(signal) {
    if (!localCache() || lengthOf(setup) !== release.size) fail('integrity')
    if ((await digest(setup, signal)) !== release.sha256) fail('integrity')
  }
  function ownCache() {
    fs.mkdirSync(cache, { recursive: true })
    if (!localCache()) fail('disk')
  }
  async function download(signal) {
    ownCache()
    const { version, size, sha256 } = release
    await load({
      fetch, url: installerURL(version), size, file: partial, tag, signal, show, idle, pause,
      proof: async () => (await digest(partial, signal)) === sha256,
      remember(next) {
        tag = next
        writePrivateFile(begun, JSON.stringify({ list: release, tag }))
      },
    })
    keep(partial)
  }
  // The list goes first. If the program ends in between, the next start finds a complete download.
  function keep(file) {
    writePrivateFile(receipt, JSON.stringify(release))
    fs.renameSync(file, setup)
    drop()
    ready = true
    show('ready')
  }
  async function published(signal) {
    const chunks = []
    const res = await receive(fetch, feed, signal, {
      total: 20000,
      open: ({ status }) => (status === 200 ? maxManifest : fail('network')),
      consume: (chunk) => { chunks.push(chunk) },
    })
    const next = parse(Buffer.concat(chunks), publicKey)
    if (res.published && res.published !== next.version) fail('integrity')
    return next
  }
  async function check(signal) {
    show('checking')
    const next = await published(signal)
    const same = release && next.version === release.version && next.sha256 === release.sha256
    // One that the player got elsewhere can be ahead of GitHub.
    if (ready && (same || newer(release.version, next.version))) return show('ready')
    if (ready) discard()
    if (!same) drop()
    if (!newer(next.version, current)) {
      release = undefined
      return show('current')
    }
    release = next
    if (mode === 'auto') await download(signal)
    else show('available')
  }
  /** Signed lists that lie beside an installer, whatever a browser or a net disk made of the name. */
  function beside(folder) {
    const names = fs.readdirSync(folder).filter((name) => /^ForeverLens-windows-x64.*\.json$/i.test(name))
    return names.slice(0, 20).flatMap((name) => {
      try { return [parse(smallFile(path.join(folder, name), maxManifest), publicKey)] } catch { return [] }
    })
  }
  // An installer that the player got elsewhere. A signed list has to name exactly these bytes: the
  // one already here, one beside the file, or the published one.
  async function adopt(file, signal) {
    show('verifying')
    const { size } = fs.statSync(file)
    const sha256 = await digest(file, signal)
    const names = (list) => list.size === size && list.sha256 === sha256
    const lists = [release, ...beside(path.dirname(file))].filter(Boolean)
    if (!lists.some(names)) {
      try {
        lists.push(await published(signal))
      } catch {
        signal.throwIfAborted()
      }
    }
    const list = lists.find(names)
    if (!list) {
      // The list of another version says nothing about this file. Its name tells which one it is.
      const version = /\d+\.\d+\.\d+/.exec(path.basename(file))?.[0]
      if (lists.some((other) => !version || other.version === version)) fail('mismatch')
      fail(version && !newer(version, current) ? 'old' : 'unlisted')
    }
    if (!newer(list.version, current)) fail('old')
    ownCache()
    try {
      await fs.promises.copyFile(file, copy)
      if (lengthOf(copy) !== size || (await digest(copy, signal)) !== sha256) fail('mismatch')
      discard()
      release = list
      keep(copy)
    } finally {
      remove(copy)
    }
  }
  async function apply(signal) {
    show('installing')
    try {
      await verifyFile(signal)
    } catch (error) {
      if (!signal.aborted) discard()
      throw error
    }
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
      const before = ready ? 'ready' : release ? 'available' : 'idle'
      if (job.signal.aborted) return show(before)
      const reason = reasonOf(error)
      if (state.phase === 'checking') {
        // A look at the list that failed changes nothing about what is already here.
        if (ready || held()) return show(before, { error: reason })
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
    // The program can have ended while a picked installer was copied.
    remove(copy)
    // Nothing that an earlier start has left is run or offered before the signature of its list and
    // the file were checked. A complete download can be installed offline, an incomplete one goes on.
    const done = known(receipt)
    if (done) {
      release = done.list
      ready = true
      void run(async (signal) => {
        show('verifying')
        try {
          await verifyFile(signal)
        } catch (error) {
          signal.throwIfAborted()
          discard()
          if (!resume() && mode === 'manual') throw error
        }
        if (mode !== 'manual') return check(signal)
        show(ready ? 'ready' : release ? 'available' : 'idle')
      })
    } else {
      discard()
      if (resume()) show('available')
    }
    timer = setInterval(automatic, 86400000)
    timer.unref()
    automatic()
  }
  async function action(command) {
    if (stopped || state.phase === 'installing') return state
    if (command === 'cancel' && ['checking', 'downloading'].includes(state.phase)) task?.abort()
    else if (!task && modes.includes(command)) {
      writePrivateFile(modeFile(dir), command)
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
  /** A file that the player has chosen. Only the main process can name one. */
  function choose(file) {
    if (!stopped && !task && state.phase !== 'installing') void run((signal) => adopt(file, signal))
    return state
  }
  function stop() {
    stopped = true
    clearInterval(timer)
    task?.abort()
  }
  return { start, stop, status: () => state, action, choose }
}
module.exports = { createUpdater, githubFetch, registeredInstall, updateArgs, modes, modeFile, readMode, smallFile }
