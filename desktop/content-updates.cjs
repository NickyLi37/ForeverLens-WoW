const fs = require('node:fs')
const path = require('node:path')
const { fail, reasonOf, receive, lengthOf, load } = require('./download.cjs')
const { fits, listURL, maxHeader, packURL, readHeader } = require('./content-pack.cjs')
const { writePrivateFile } = require('./preferences.cjs')
const { modes, modeFile, readMode, smallFile } = require('./updater.cjs')

/**
 * Looks for newer guide data, loads them and stores them. By hand, unless the player has chosen
 * otherwise for the program. `guide` is the store that checks a pack before it is kept.
 */
function contentUpdates({ dir, current, fetch, emit, guide, key, idle, pause }) {
  const partial = path.join(guide.folder, 'download.part')
  const begun = path.join(guide.folder, 'download.json')
  let mode = readMode(dir)
  let next, tag, task, timer, stopped = false, state

  const brief = ({ number, date }) => ({ number, date })
  function show(phase, details) {
    const received = next ? lengthOf(partial) : 0
    const waiting = guide.waiting()
    state = {
      ...brief(guide.used()), mode, phase, ...(guide.tables() && { newer: true }), ...(waiting && { ready: brief(waiting) }),
      ...(next && { next: { ...brief(next.header), size: next.size } }), ...(received && { received }), ...details,
    }
    if (!stopped && emit) emit(state)
  }
  function drop() {
    next = tag = undefined
    for (const file of [partial, begun]) {
      try { fs.unlinkSync(file) } catch {}
    }
  }
  /** The signed first line of a pack, which is also published on its own. */
  function offer(line) {
    const header = readHeader(line, key)
    return { line, header, size: line.length + 1 + header.size }
  }
  const wanted = ({ number }) => number > (guide.waiting() ?? guide.used()).number
  async function published(signal) {
    const chunks = []
    await receive(fetch, listURL, signal, {
      total: 20000,
      open: ({ status }) => (status === 200 ? maxHeader + 1 : fail('network')),
      consume: (chunk) => { chunks.push(chunk) },
    })
    const bytes = Buffer.concat(chunks)
    return offer(bytes.at(-1) === 10 ? bytes.subarray(0, -1) : bytes)
  }
  async function check(signal, asked) {
    show('checking')
    let found
    try {
      found = await published(signal)
    } catch (error) {
      // As long as nothing was published on its own, the program's data are the newest.
      if (error.reason !== 'unavailable') throw error
      drop()
      return show('current')
    }
    if (found.header.sha256 !== next?.header.sha256) drop()
    if (!wanted(found.header)) return show('current')
    // Data that were given up come back when the player looks for them, and not on their own even then.
    const given = found.header.number === guide.refused()
    if (given && !asked && !next) return show('idle')
    fits(found.header, current)
    next = found
    if (mode === 'auto' && !given) await download(signal)
    else show('available')
  }
  async function download(signal) {
    const { line, header, size } = next
    fs.mkdirSync(guide.folder, { recursive: true })
    await load({
      fetch, url: packURL(header.number), size, file: partial, tag, signal, idle, pause, show,
      remember(value) {
        tag = value
        writePrivateFile(begun, JSON.stringify({ line: line.toString(), tag }))
      },
      proof() {
        const bytes = guide.read(partial)
        if (!bytes.subarray(0, line.length).equals(line)) return false
        try {
          guide.keep(bytes)
        } catch (error) {
          if (error.reason === 'integrity') return false
          throw error
        }
        return true
      },
    })
    drop()
    show('ready')
  }
  async function run(operation) {
    const job = task = new AbortController()
    try {
      await operation(job.signal)
    } catch (error) {
      if (stopped) return
      const before = next ? 'available' : 'idle'
      if (job.signal.aborted) return show(before)
      const { needs } = error
      show('error', { error: reasonOf(error), ...(needs && { needs }) })
    } finally {
      task = undefined
    }
  }
  function automatic() {
    if (!stopped && mode !== 'manual' && !task) void run(check)
  }
  function start() {
    try {
      const { line, tag: name } = JSON.parse(smallFile(begun, 4096).toString('utf8'))
      const kept = offer(Buffer.from(line))
      if (wanted(kept.header) && lengthOf(partial)) {
        next = kept
        tag = typeof name === 'string' ? name : undefined
      }
    } catch {}
    if (!next) drop()
    show(next ? 'available' : 'idle')
    timer = setInterval(automatic, 86400000)
    timer.unref()
    automatic()
  }
  async function action(command) {
    if (stopped) return state
    if (command === 'cancel') task?.abort()
    else if (modes.includes(command)) {
      writePrivateFile(modeFile(dir), command)
      mode = command
      state = { ...state, mode }
      emit(state)
      if (mode === 'auto' && next && !task) void run(download)
      else if (!next) automatic()
    } else if (!task && command === 'check') void run((signal) => check(signal, true))
    else if (!task && command === 'download' && next) void run(download)
    return state
  }
  /** A file that the player has chosen. Only the main process can name one. */
  function choose(file) {
    if (!stopped && !task) void run(async () => {
      show('verifying')
      guide.keep(guide.read(file))
      if (next && !wanted(next.header)) drop()
      show('ready')
    })
    return state
  }
  /** The page was loaded again. What was waiting is in use now, or what was in use waits again. */
  function refresh() {
    if (!task) show(next ? 'available' : 'idle')
  }
  function stop() {
    stopped = true
    clearInterval(timer)
    task?.abort()
  }
  return { start, stop, status: () => state, action, choose, refresh }
}
module.exports = { contentUpdates }
